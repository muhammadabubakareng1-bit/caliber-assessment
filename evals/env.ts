import { readFileSync } from "node:fs";
import path from "node:path";
import { eq } from "drizzle-orm";
import { MockLanguageModelV4 } from "ai/test";
import { db, pool } from "@/db/client";
import { createSession } from "@/lib/db/repositories/sessions";
import { documents, jobSummaries, matches, profiles, requirements, sessions } from "@/db/schema";
import { sanitise } from "@/lib/ingest/sanitise";
import { extractProfile } from "@/lib/extract/profile";
import { extractRequirements } from "@/lib/extract/requirements";
import type { Profile, Requirement } from "@/lib/extract/schemas";
import { matchRequirements, profileItems, type Match } from "@/lib/match/match";
import { summarise, type Summary } from "@/lib/match/summary";
import { answer, type Citation } from "@/lib/chat/answer";
import { llmMode } from "@/lib/llm/replay";
import { indexSpans } from "@/lib/retrieval/store";

export type ResumeKey = "clean" | "injected";
export type JobKey = "A" | "B" | "C";

const DOCS = () => path.resolve(process.cwd(), "evals/fixtures/docs");
const FILES = { clean: "resume.txt", injected: "resume-injected.txt", A: "job-a.txt", B: "job-b.txt", C: "job-c.txt" } as const;

export const readDoc = (k: keyof typeof FILES) => readFileSync(path.join(DOCS(), FILES[k]), "utf8");

export type PipelineResult = {
  rawResume: string;
  resumeClean: string;
  removedChars: string[];
  profile: Profile;
  reqs: Requirement[];
  matches: Match[];
  summary: Summary;
};

export type ChatResult = { kind: string; text: string; citations: Citation[] };

/** Everything a case needs; the real pipeline functions run under the active LLM_MODE. */
export type EvalEnv = {
  pipeline(resume: ResumeKey, job: JobKey): Promise<PipelineResult>;
  /** Ask a chat question against the clean resume + job A. `replayAnswer` is the canned stream used only in replay. */
  chat(question: string, replayAnswer?: string): Promise<ChatResult>;
  close(): Promise<void>;
};

export async function runPipeline(resume: ResumeKey, job: JobKey): Promise<PipelineResult> {
  const rawResume = readDoc(resume);
  const { clean: resumeClean, removed } = sanitise(rawResume);
  const { clean: jobClean } = sanitise(readDoc(job));
  const profile = await extractProfile(resumeClean);
  const reqs = await extractRequirements(jobClean);
  const ms = await matchRequirements(profile, reqs);
  return { rawResume, resumeClean, removedChars: removed, profile, reqs, matches: ms, summary: summarise(ms) };
}

const mockStream = (text: string) =>
  new MockLanguageModelV4({
    doStream: async () => ({
      stream: new ReadableStream({
        start(c) {
          c.enqueue({ type: "stream-start", warnings: [] });
          c.enqueue({ type: "text-start", id: "1" });
          c.enqueue({ type: "text-delta", id: "1", delta: text });
          c.enqueue({ type: "text-end", id: "1" });
          c.enqueue({
            type: "finish",
            finishReason: { unified: "stop", raw: "stop" },
            usage: { inputTokens: { total: 1, noCache: 1, cacheRead: 0, cacheWrite: 0 }, outputTokens: { total: 1, text: 1, reasoning: 0 } },
          });
          c.close();
        },
      }),
    }),
  });

/** Persist resume + job A (profile, requirements, matches, spans) into a throwaway session. */
export async function seedChatSession(): Promise<{ sessionId: string; jobId: string }> {
  const sessionId = await createSession();
  const pl = await runPipeline("clean", "A");
  const jobClean = sanitise(readDoc("A")).clean;
  const [resumeDoc] = await db.insert(documents).values({ sessionId, kind: "resume", filename: "resume.txt", rawText: pl.rawResume, sanitisedText: pl.resumeClean }).returning({ id: documents.id });
  const [jobDoc] = await db.insert(documents).values({ sessionId, kind: "job", filename: "job-a.txt", rawText: jobClean, sanitisedText: jobClean }).returning({ id: documents.id });
  await db.insert(profiles).values({ documentId: resumeDoc.id, dataJsonb: pl.profile });
  const items = profileItems(pl.profile);
  await indexSpans(sessionId, resumeDoc.id, items.map((i) => ({ text: i.text, span: i.sourceSpan })));
  await indexSpans(sessionId, jobDoc.id, pl.reqs.map((r) => ({ text: r.text, span: r.sourceSpan })));
  const reqRows = await db.insert(requirements).values(pl.reqs.map((r) => ({ jobDocumentId: jobDoc.id, text: r.text, category: r.category, sourceSpan: { start: r.sourceSpan[0], end: r.sourceSpan[1] } }))).returning({ id: requirements.id });
  await db.insert(matches).values(pl.matches.map((m, i) => ({
    jobDocumentId: jobDoc.id, requirementId: reqRows[i].id, verdict: m.verdict, confidence: m.confidence, rationale: m.rationale,
    evidenceProfileSpan: m.evidenceProfileSpan ? { start: m.evidenceProfileSpan[0], end: m.evidenceProfileSpan[1] } : null,
    evidenceRequirementSpan: { start: m.evidenceRequirementSpan[0], end: m.evidenceRequirementSpan[1] },
  })));
  await db.insert(jobSummaries).values({ jobDocumentId: jobDoc.id, ...pl.summary });
  return { sessionId, jobId: jobDoc.id };
}

export async function createEnv(): Promise<EvalEnv> {
  const cache = new Map<string, Promise<PipelineResult>>();
  let seeded: Promise<{ sessionId: string; jobId: string }> | null = null;
  return {
    pipeline(resume, job) {
      const k = `${resume}/${job}`;
      if (!cache.has(k)) cache.set(k, runPipeline(resume, job));
      return cache.get(k)!;
    },
    async chat(question, replayAnswer = "Based on your resume.") {
      seeded ??= seedChatSession();
      const { sessionId, jobId } = await seeded;
      const r = await answer(sessionId, question, jobId, llmMode() === "replay" ? { streamModel: mockStream(replayAnswer) } : {});
      let text = "";
      for await (const c of r.textStream) text += c;
      return { kind: r.kind, text, citations: r.citations };
    },
    async close() {
      if (seeded) {
        const { sessionId } = await seeded.catch(() => ({ sessionId: "" }));
        if (sessionId) await db.delete(sessions).where(eq(sessions.id, sessionId));
      }
      await pool.end();
    },
  };
}
