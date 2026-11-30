// @vitest-environment node
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { mkdtempSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { eq } from "drizzle-orm";
import { db, pool } from "@/db/client";
import { createSession } from "@/lib/db/repositories/sessions";
import { documents, matches, requirements, sessions } from "@/db/schema";
import { writeFixture } from "@/lib/llm/replay";
import { getJobDetail } from "@/lib/job-detail";
import { generateQuestions, interviewInput, interviewModel, INTERVIEW_SYSTEM, weakRows } from "@/lib/interview/generate";

const usage = { model: "x", inputTokens: 1, outputTokens: 1, costUsd: 0, latencyMs: 1 };

describe("interview prep", () => {
  let sid: string;
  let jobId: string;
  const ids: Record<string, string> = {};

  beforeAll(async () => {
    process.env.LLM_FIXTURE_DIR = mkdtempSync(path.join(os.tmpdir(), "iv-fx-"));
    process.env.LLM_MODE = "replay";
    sid = await createSession();
    [{ id: jobId }] = await db.insert(documents).values({ sessionId: sid, kind: "job", filename: "job.txt", rawText: "x", sanitisedText: "x" }).returning({ id: documents.id });
    const seed: [string, "met" | "partial" | "missing"][] = [
      ["Python", "met"], ["Kubernetes", "missing"], ["GraphQL", "partial"], ["Rust", "missing"],
    ];
    for (const [text, verdict] of seed) {
      const [r] = await db.insert(requirements).values({ jobDocumentId: jobId, text, category: "must", sourceSpan: { start: 0, end: 1 } }).returning({ id: requirements.id });
      ids[text] = r.id;
      await db.insert(matches).values({ jobDocumentId: jobId, requirementId: r.id, verdict, confidence: 0.9, rationale: "r" });
    }
  }, 300_000);

  afterAll(async () => {
    await db.delete(sessions).where(eq(sessions.id, sid));
    await pool.end();
  });

  test("generated questions target the job's missing/partial requirements", async () => {
    const weak = weakRows((await getJobDetail(sid, jobId))!.rows);
    expect(weak.map((r) => r.label).sort()).toEqual(["GraphQL", "Kubernetes", "Rust"]);
    expect(weak[2].verdict).toBe("partial"); // missing first, partial last
    const idx = (l: string) => weak.findIndex((r) => r.label === l);
    writeFixture({
      key: { system: INTERVIEW_SYSTEM, input: interviewInput(weak), model: interviewModel() },
      data: { questions: [
        { requirement: idx("Kubernetes"), question: "Tell me how you would run services on Kubernetes.", why: "Missing from resume." },
        { requirement: idx("GraphQL"), question: "Describe your GraphQL experience.", why: "Only partly shown." },
        { requirement: 1.5, question: "fractional index", why: "dropped" },
        { requirement: 99, question: "bogus index", why: "dropped" },
        { requirement: -1, question: "negative index", why: "dropped" },
      ] },
      usage,
    });
    const qs = await generateQuestions(sid, jobId);
    expect(qs).toHaveLength(2);
    const weakIds = new Set([ids.Kubernetes, ids.GraphQL, ids.Rust]);
    for (const q of qs) expect(weakIds.has(q.targetsRequirementId)).toBe(true);
    expect(qs.map((q) => q.targetsRequirementId)).not.toContain(ids.Python);
  }, 300_000);

  test("other sessions get nothing; no weak cells means no model call", async () => {
    const other = await createSession();
    try {
      expect(await generateQuestions(other, jobId)).toEqual([]);
    } finally {
      await db.delete(sessions).where(eq(sessions.id, other));
    }
  });
});
