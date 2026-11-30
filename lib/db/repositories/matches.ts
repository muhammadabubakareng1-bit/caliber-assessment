import { and, asc, eq } from "drizzle-orm";
import { db } from "@/db/client";
import { documents, jobSummaries, matches, requirements } from "@/db/schema";
import type { Executor } from "./executor";

export type NewMatch = typeof matches.$inferInsert;

export async function insertMatches(rows: NewMatch[], exec: Executor = db): Promise<void> {
  if (rows.length === 0) return;
  await exec.insert(matches).values(rows);
}

/** Per-requirement match rows for a job, ordered by category then text. */
export async function listJobMatchRows(jobId: string) {
  return db
    .select({
      matchId: matches.id, requirementId: matches.requirementId, label: requirements.text,
      verdict: matches.verdict, category: requirements.category,
    })
    .from(matches)
    .innerJoin(requirements, eq(requirements.id, matches.requirementId))
    .where(eq(matches.jobDocumentId, jobId))
    .orderBy(asc(requirements.category), asc(requirements.text));
}

/** One match with its requirement's source span, only if its job belongs to the session. */
export async function getMatchWithRequirement(sessionId: string, matchId: string) {
  const [row] = await db
    .select({
      match: matches,
      requirementSpan: requirements.sourceSpan,
      jobText: documents.sanitisedText,
    })
    .from(matches)
    .innerJoin(documents, eq(documents.id, matches.jobDocumentId))
    .leftJoin(requirements, eq(requirements.id, matches.requirementId))
    .where(and(eq(matches.id, matchId), eq(documents.sessionId, sessionId), eq(documents.kind, "job")));
  return row ?? null;
}

/** Chat context for a job owned by the session; null when it isn't. */
export async function getJobMatchContext(sessionId: string, jobId: string) {
  const [job] = await db
    .select({ id: documents.id })
    .from(documents)
    .where(and(eq(documents.id, jobId), eq(documents.sessionId, sessionId), eq(documents.kind, "job")));
  if (!job) return null;
  const rows = await db
    .select({
      reqText: requirements.text,
      category: requirements.category,
      verdict: matches.verdict,
      rationale: matches.rationale,
    })
    .from(matches)
    .innerJoin(requirements, eq(requirements.id, matches.requirementId))
    .where(eq(matches.jobDocumentId, jobId));
  const [summary] = await db.select().from(jobSummaries).where(eq(jobSummaries.jobDocumentId, jobId));
  return { rows, summary: summary ?? null };
}
