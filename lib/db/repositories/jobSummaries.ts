import { and, eq } from "drizzle-orm";
import { db } from "@/db/client";
import { documents, jobSummaries } from "@/db/schema";
import type { Executor } from "./executor";

export type NewJobSummary = typeof jobSummaries.$inferInsert;

export async function insertJobSummary(row: NewJobSummary, exec: Executor = db): Promise<void> {
  await exec.insert(jobSummaries).values(row);
}

/** Per-job summaries for a session; title is the job document's filename. */
export async function listJobSummariesBySession(sessionId: string) {
  return db
    .select({
      jobId: jobSummaries.jobDocumentId,
      title: documents.filename,
      metCount: jobSummaries.metCount,
      partialCount: jobSummaries.partialCount,
      missingCount: jobSummaries.missingCount,
      band: jobSummaries.band,
    })
    .from(jobSummaries)
    .innerJoin(documents, eq(documents.id, jobSummaries.jobDocumentId))
    .where(and(eq(documents.sessionId, sessionId), eq(documents.kind, "job")));
}
