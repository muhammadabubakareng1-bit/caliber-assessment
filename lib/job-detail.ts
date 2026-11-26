import { and, asc, desc, eq } from "drizzle-orm";
import { db } from "@/db/client";
import { documents, matches, requirements } from "@/db/schema";
import { MISSING_RATIONALE } from "@/lib/match/match";
import type { Verdict } from "@/lib/match/schema";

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
  const [job] = await db.select({ id: documents.id, title: documents.filename }).from(documents)
    .where(and(eq(documents.id, jobId), eq(documents.sessionId, sessionId), eq(documents.kind, "job")));
  if (!job) return null;
  const rows = await db
    .select({
      matchId: matches.id, requirementId: matches.requirementId, label: requirements.text,
      verdict: matches.verdict, category: requirements.category,
    })
    .from(matches)
    .innerJoin(requirements, eq(requirements.id, matches.requirementId))
    .where(eq(matches.jobDocumentId, jobId))
    .orderBy(asc(requirements.category), asc(requirements.text));
  return { jobId: job.id, title: job.title, rows };
}

/** Exact evidence for one match; null when it isn't in this session. */
export async function getEvidence(sessionId: string, matchId: string): Promise<EvidenceData | null> {
  if (!UUID.test(sessionId) || !UUID.test(matchId)) return null;
  const [m] = await db.select().from(matches).where(eq(matches.id, matchId));
  if (!m) return null;
  const [job] = await db.select().from(documents)
    .where(and(eq(documents.id, m.jobDocumentId), eq(documents.sessionId, sessionId), eq(documents.kind, "job")));
  if (!job) return null;
  const [req] = await db.select().from(requirements).where(eq(requirements.id, m.requirementId));
  const rs = m.evidenceRequirementSpan ?? req?.sourceSpan ?? null;
  if (!rs) return null;
  let profileText: string | null = null;
  let profileSpan: [number, number] | null = null;
  if (m.verdict !== "missing" && m.evidenceProfileSpan) {
    const [resume] = await db.select().from(documents)
      .where(and(eq(documents.sessionId, sessionId), eq(documents.kind, "resume")))
      .orderBy(desc(documents.createdAt)).limit(1);
    if (resume) {
      profileText = resume.sanitisedText;
      profileSpan = [m.evidenceProfileSpan.start, m.evidenceProfileSpan.end];
    }
  }
  return {
    profileText, profileSpan,
    requirementText: job.sanitisedText, requirementSpan: [rs.start, rs.end],
    verdict: m.verdict, rationale: m.rationale || (m.verdict === "missing" ? MISSING_RATIONALE : ""),
  };
}
