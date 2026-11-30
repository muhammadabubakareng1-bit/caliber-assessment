import { listJobSummariesBySession } from "@/lib/db/repositories/jobSummaries";
import type { JobSummary } from "@/lib/match/summary";

/** Per-job fit summaries for a session. Title is the job document's filename. */
export async function getResults(sessionId: string): Promise<JobSummary[]> {
  return listJobSummariesBySession(sessionId);
}
