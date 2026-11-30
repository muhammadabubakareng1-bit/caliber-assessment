import { MISSING_RATIONALE } from "@/lib/match/match";
import type { Verdict } from "@/lib/match/schema";
import { getLatestResumeText, getJobTitleInSession } from "@/lib/db/repositories/documents";
import { getMatchWithRequirement, listJobMatchRows } from "@/lib/db/repositories/matches";

export const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export type JobRow = { matchId: string; requirementId: string; label: string; verdict: Verdict; category: "must" | "nice" };
export type JobDetail = { jobId: string; title: string; rows: JobRow[] };
export type EvidenceData = {
  profileText: string | null;
  profileSpan: [number, number] | null;
  requirementText: string;
  requirementSpan: [number, number];
  verdict: Verdict;
  rationale: string;
};

/** Per-requirement rows for one job; null when the job isn't in this session. */
export async function getJobDetail(sessionId: string, jobId: string): Promise<JobDetail | null> {
  if (!UUID.test(sessionId) || !UUID.test(jobId)) return null;
  const job = await getJobTitleInSession(sessionId, jobId);
  if (!job) return null;
  const rows = await listJobMatchRows(jobId);
  return { jobId: job.id, title: job.title, rows };
}

/** Exact evidence for one match; null when it isn't in this session. */
export async function getEvidence(sessionId: string, matchId: string): Promise<EvidenceData | null> {
  if (!UUID.test(sessionId) || !UUID.test(matchId)) return null;
  const found = await getMatchWithRequirement(sessionId, matchId);
  if (!found) return null;
  const m = found.match;
  const rs = m.evidenceRequirementSpan ?? found.requirementSpan;
  if (!rs) return null;
  let profileText: string | null = null;
  let profileSpan: [number, number] | null = null;
  if (m.verdict !== "missing" && m.evidenceProfileSpan) {
    const resumeText = await getLatestResumeText(sessionId);
    if (resumeText !== null) {
      profileText = resumeText;
      profileSpan = [m.evidenceProfileSpan.start, m.evidenceProfileSpan.end];
    }
  }
  return {
    profileText, profileSpan,
    requirementText: found.jobText, requirementSpan: [rs.start, rs.end],
    verdict: m.verdict, rationale: m.rationale || (m.verdict === "missing" ? MISSING_RATIONALE : ""),
  };
}
