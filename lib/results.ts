import { and, eq } from "drizzle-orm";
import { db } from "@/db/client";
import { documents, jobSummaries } from "@/db/schema";
import type { JobSummary } from "@/lib/match/summary";

/** Per-job fit summaries for a session. Title is the job document's filename. */
export async function getResults(sessionId: string): Promise<JobSummary[]> {
  const rows = await db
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
  return rows;
}
