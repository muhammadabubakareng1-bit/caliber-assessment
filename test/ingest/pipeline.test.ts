// @vitest-environment node
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { eq, inArray } from "drizzle-orm";
import { db, pool } from "@/db/client";
import { createSession } from "@/lib/db/repositories/sessions";
import {
  documents, embeddings, jobSummaries, matches, profiles, requirements, sessions,
} from "@/db/schema";
import { writeFixture } from "@/lib/llm/replay";
import { wrapDocument } from "@/lib/extract/spans";
import { extractionModel, PROFILE_SYSTEM } from "@/lib/extract/profile";
import { REQUIREMENTS_SYSTEM } from "@/lib/extract/requirements";
import { buildMatchInput, matchModel, MATCH_SYSTEM } from "@/lib/match/match";
import { sanitise } from "@/lib/ingest/sanitise";
import { extractProfile } from "@/lib/extract/profile";
import { extractRequirements } from "@/lib/extract/requirements";
import { MAX_JOBS, runIngest, type IngestEvent } from "@/lib/ingest/pipeline";

const resumeText = `Jane Doe
Skills: TypeScript, PostgreSQL
Senior Engineer, Acme 2019-2023
Led a team of five engineers
BSc Computer Science, State University`;
const jobText = `Required: 5+ years of TypeScript
Required: experience with Kubernetes
Nice to have: PostgreSQL`;

const failJobText = `Required: fluent Klingon
Required: Rust`;

const file = (name: string, text: string, mime = "text/plain") => ({
  name, mime, buffer: Buffer.from(text),
});
const usage = (model: string) => ({ model, inputTokens: 1, outputTokens: 1, costUsd: 0, latencyMs: 1 });
const collect = async (it: AsyncIterable<IngestEvent>) => {
  const out: IngestEvent[] = [];
  for await (const e of it) out.push(e);
  return out;
};

let dir: string;
const created: string[] = [];
beforeAll(async () => {
  dir = mkdtempSync(path.join(tmpdir(), "fx-"));
  process.env.LLM_FIXTURE_DIR = dir;
  process.env.LLM_MODE = "replay";
  const rc = sanitise(resumeText).clean;
  const jc = sanitise(jobText).clean;
  writeFixture({
    key: { system: PROFILE_SYSTEM, input: wrapDocument(rc), model: extractionModel() },
    data: {
      skills: ["TypeScript", "PostgreSQL"],
      roles: [{ title: "Senior Engineer, Acme 2019-2023", bullets: ["Led a team of five engineers"] }],
      education: ["BSc Computer Science, State University"],
    },
    usage: usage(extractionModel()),
  });
  writeFixture({
    key: { system: REQUIREMENTS_SYSTEM, input: wrapDocument(jc), model: extractionModel() },
    data: {
      requirements: [
        { text: "5+ years of TypeScript", category: "must" },
        { text: "experience with Kubernetes", category: "must" },
        { text: "PostgreSQL", category: "nice" },
      ],
    },
    usage: usage(extractionModel()),
  });
  // requirements fixture exists but NO match fixture -> matching throws mid-pipeline
  writeFixture({
    key: { system: REQUIREMENTS_SYSTEM, input: wrapDocument(sanitise(failJobText).clean), model: extractionModel() },
    data: { requirements: [
      { text: "fluent Klingon", category: "must" },
      { text: "Rust", category: "must" },
    ] },
    usage: usage(extractionModel()),
  });
  const profile = await extractProfile(rc);
  const reqs = await extractRequirements(jc);
  writeFixture({
    key: { system: MATCH_SYSTEM, input: buildMatchInput(profile, reqs), model: matchModel() },
    data: {
      results: [
        { requirement: 0, verdict: "met", confidence: 0.9, rationale: "Lists TypeScript.", evidenceItem: 0 },
        { requirement: 1, verdict: "missing", confidence: 0.9, rationale: "x", evidenceItem: null },
        { requirement: 2, verdict: "met", confidence: 0.8, rationale: "Lists PostgreSQL.", evidenceItem: 1 },
      ],
    },
    usage: usage(matchModel()),
  });
}, 60_000);
afterAll(async () => {
  if (created.length) await db.delete(sessions).where(inArray(sessions.id, created));
  await pool.end();
  rmSync(dir, { recursive: true, force: true });
  delete process.env.LLM_FIXTURE_DIR;
  delete process.env.LLM_MODE;
});

describe("runIngest", () => {
  test("ingest fixture populates all tables and emits stage events", async () => {
    const sid = await createSession();
    created.push(sid);
    const events = await collect(
      runIngest(sid, { resume: file("r.txt", resumeText), jobs: [file("j.txt", jobText)] }),
    );
    const stages = events.map((e) => e.stage);
    expect(stages).toEqual(expect.arrayContaining(["parse", "extract-profile", "match", "embed", "done"]));
    expect(events.some((e) => e.error)).toBe(false);

    const docs = await db.select().from(documents).where(eq(documents.sessionId, sid));
    expect(docs.map((d) => d.kind).sort()).toEqual(["job", "resume"]);
    const resume = docs.find((d) => d.kind === "resume")!;
    const job = docs.find((d) => d.kind === "job")!;
    expect(resume.rawText).toBe(resumeText);
    expect(resume.sanitisedText).toBeTruthy();
    expect(await db.select().from(profiles).where(eq(profiles.documentId, resume.id))).toHaveLength(1);
    const reqs = await db.select().from(requirements).where(eq(requirements.jobDocumentId, job.id));
    expect(reqs).toHaveLength(3);
    const ms = await db.select().from(matches).where(eq(matches.jobDocumentId, job.id));
    expect(ms).toHaveLength(3);
    expect(ms.filter((m) => m.verdict === "met")).toHaveLength(2);
    const [sum] = await db.select().from(jobSummaries).where(eq(jobSummaries.jobDocumentId, job.id));
    expect(sum).toMatchObject({ metCount: 2, missingCount: 1, band: "moderate" });
    const emb = await db.select().from(embeddings).where(inArray(embeddings.documentId, [resume.id, job.id]));
    expect(emb.length).toBe(5 + 3); // skills 2 + title 1 + bullet 1 + education 1, plus 3 requirements
    expect(emb.map((e) => e.text)).toContain("Led a team of five engineers");

    // re-ingest replaces rather than duplicates
    await collect(runIngest(sid, { resume: file("r.txt", resumeText), jobs: [file("j.txt", jobText)] }));
    expect(await db.select().from(documents).where(eq(documents.sessionId, sid))).toHaveLength(2);
  }, 180_000);

  test("unreadable job emits error and is skipped; caps enforced", async () => {
    const sid = await createSession();
    created.push(sid);
    const events = await collect(
      runIngest(sid, {
        resume: file("r.txt", resumeText),
        jobs: [file("bad.bin", "x", "application/octet-stream"), file("j.txt", jobText)],
      }),
    );
    expect(events.some((e) => e.stage === "error" && /bad\.bin/.test(e.error!))).toBe(true);
    expect(events.at(-1)?.stage).toBe("done");
    const docs = await db.select().from(documents).where(eq(documents.sessionId, sid));
    expect(docs).toHaveLength(2);

    const many = Array.from({ length: MAX_JOBS + 1 }, (_, i) => file(`j${i}.txt`, jobText));
    const capped = await collect(runIngest(sid, { resume: file("r.txt", resumeText), jobs: many }));
    expect(capped).toHaveLength(1);
    expect(capped[0].stage).toBe("error");
  }, 180_000);

  test("job failing mid-pipeline leaves no orphan rows; others persist", async () => {
    const sid = await createSession();
    created.push(sid);
    const events = await collect(
      runIngest(sid, {
        resume: file("r.txt", resumeText),
        jobs: [file("fail.txt", failJobText), file("j.txt", jobText)],
      }),
    );
    expect(events.some((e) => e.stage === "error" && /fail\.txt/.test(e.error!) && !e.fatal)).toBe(true);
    expect(events.at(-1)?.stage).toBe("done");
    const docs = await db.select().from(documents).where(eq(documents.sessionId, sid));
    expect(docs.map((d) => d.filename).sort()).toEqual(["j.txt", "r.txt"]);
    const ids = docs.map((d) => d.id);
    // no rows tied to any document other than the two persisted ones
    const reqs = await db.select().from(requirements).where(inArray(requirements.jobDocumentId, ids));
    expect(reqs.map((r) => r.text)).not.toContain("fluent Klingon");
    expect(reqs).toHaveLength(3);
    const sums = await db.select().from(jobSummaries).where(inArray(jobSummaries.jobDocumentId, ids));
    expect(sums).toHaveLength(1);
    const emb = await db.select().from(embeddings).where(inArray(embeddings.documentId, ids));
    expect(emb).toHaveLength(8);
    expect(emb.map((e) => e.text)).not.toContain("fluent Klingon");
  }, 180_000);

  test("failed re-ingest (unreadable resume) preserves prior data and is fatal", async () => {
    const sid = await createSession();
    created.push(sid);
    await collect(runIngest(sid, { resume: file("r.txt", resumeText), jobs: [file("j.txt", jobText)] }));
    const events = await collect(
      runIngest(sid, { resume: file("bad.bin", "x", "application/octet-stream"), jobs: [file("j.txt", jobText)] }),
    );
    expect(events.at(-1)).toMatchObject({ stage: "error", fatal: true });
    expect(await db.select().from(documents).where(eq(documents.sessionId, sid))).toHaveLength(2);
  }, 180_000);
});
