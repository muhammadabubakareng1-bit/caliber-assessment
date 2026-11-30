import { config } from "@/lib/config";
import { randomUUID } from "node:crypto";
import { withTransaction } from "@/lib/db/repositories/executor";
import { deleteSessionDocuments, insertDocument } from "@/lib/db/repositories/documents";
import { insertProfile } from "@/lib/db/repositories/profiles";
import { insertRequirements } from "@/lib/db/repositories/requirements";
import { insertMatches } from "@/lib/db/repositories/matches";
import { insertJobSummary } from "@/lib/db/repositories/jobSummaries";
import { parseDocument } from "./parse";
import { sanitise } from "./sanitise";
import { extractProfile } from "@/lib/extract/profile";
import { extractRequirements } from "@/lib/extract/requirements";
import { matchRequirements, profileItems } from "@/lib/match/match";
import { summarise } from "@/lib/match/summary";
import { embed } from "@/lib/retrieval/embed";
import { insertEmbeddings, type SpanText } from "@/lib/retrieval/store";

export type IngestEvent = {
  stage: string;
  jobId?: string;
  progress?: number;
  error?: string;
  /** true on a terminal abort (nothing further will be processed). */
  fatal?: boolean;
};

export type IngestFile = { name: string; mime: string; buffer: Buffer };
export type IngestFiles = { resume: IngestFile; jobs: IngestFile[] };

/** Documented caps (bound LLM cost and memory). */
export const MAX_JOBS = config.maxJobs;
export const MAX_FILE_BYTES = config.maxFileBytes;

const fatal = (error: string): IngestEvent => ({ stage: "error", error, fatal: true });

/**
 * Re-ingest policy: a session holds exactly one resume/profile. The new resume
 * is parsed + extracted + validated FIRST; only then are the session's prior
 * documents deleted (cascade) and the new resume unit written, in ONE
 * transaction. Each job is likewise one transaction written after all LLM work,
 * so readers never see half-written documents and failures leave no orphans.
 */
export async function* runIngest(
  sessionId: string,
  files: IngestFiles,
): AsyncIterable<IngestEvent> {
  const { resume, jobs } = files;
  if (!resume) return yield fatal("A resume file is required.");
  if (jobs.length === 0) return yield fatal("At least one job file is required.");
  if (jobs.length > MAX_JOBS) return yield fatal(`Too many jobs: the maximum is ${MAX_JOBS}.`);
  if (resume.buffer.length > MAX_FILE_BYTES) {
    return yield fatal(`${resume.name} exceeds the ${MAX_FILE_BYTES / 1024 / 1024}MB file size limit.`);
  }

  const total = jobs.length + 1;
  let done = 0;
  const pct = () => Math.round((done / total) * 100);

  // ---- resume: validate fully before touching existing data ----
  yield { stage: "parse", progress: 0 };
  const parsedResume = await parseDocument(resume.buffer, resume.mime, resume.name).catch(() => ({ error: "unreadable" as const }));
  if ("error" in parsedResume) return yield fatal(`Resume ${resume.name} is unreadable.`);
  const { clean: resumeClean } = sanitise(parsedResume.text);
  yield { stage: "extract-profile", progress: pct() };
  let profile;
  try {
    profile = await extractProfile(resumeClean);
  } catch (e) {
    return yield fatal(`Resume extraction failed: ${errMsg(e)}`);
  }
  const items = profileItems(profile);
  if (items.length === 0) {
    return yield fatal("No skills, roles or education could be extracted from the resume.");
  }
  const resumeSpans: SpanText[] = items.map((i) => ({ text: i.text, span: i.sourceSpan }));
  try {
    // Embed BEFORE the transaction so a slow model load never holds a connection/lock.
    const resumeVectors = await embed(resumeSpans.map((x) => x.text));
    await withTransaction(async (tx) => {
      await deleteSessionDocuments(sessionId, tx);
      const docId = await insertDocument({
        sessionId, kind: "resume", filename: resume.name,
        rawText: parsedResume.text, sanitisedText: resumeClean,
      }, tx);
      await insertProfile(docId, profile, tx);
      await insertEmbeddings(docId, resumeSpans, resumeVectors, tx);
    });
  } catch (e) {
    return yield fatal(`Saving the resume failed: ${errMsg(e)}`);
  }
  done++;
  yield { stage: "resume-done", progress: pct() };

  // ---- jobs: a failing/oversized/unreadable job is reported and skipped ----
  for (const job of jobs) {
    try {
      if (job.buffer.length > MAX_FILE_BYTES) {
        done++;
        yield { stage: "error", error: `Job ${job.name} exceeds the ${MAX_FILE_BYTES / 1024 / 1024}MB limit; skipped.`, progress: pct() };
        continue;
      }
      yield { stage: "parse", progress: pct() };
      const parsed = await parseDocument(job.buffer, job.mime, job.name);
      if ("error" in parsed) {
        done++;
        yield { stage: "error", error: `Job ${job.name} is unreadable; skipped.`, progress: pct() };
        continue;
      }
      const { clean } = sanitise(parsed.text);
      const jobId = randomUUID();

      yield { stage: "extract-requirements", jobId, progress: pct() };
      const reqs = await extractRequirements(clean); // order preserved into matching
      const reqIds = reqs.map(() => randomUUID());

      yield { stage: "match", jobId, progress: pct() };
      const ms = await matchRequirements(profile, reqs);
      const matchRows = ms.map((m) => {
        const idx = Number(m.requirementId.replace(/^req-/, ""));
        const requirementId = reqIds[idx];
        if (!Number.isInteger(idx) || requirementId === undefined) {
          throw new Error(`Match references unknown requirement ${m.requirementId}`);
        }
        return {
          jobDocumentId: jobId, requirementId,
          verdict: m.verdict, confidence: m.confidence, rationale: m.rationale,
          evidenceProfileSpan: m.evidenceProfileSpan
            ? { start: m.evidenceProfileSpan[0], end: m.evidenceProfileSpan[1] } : null,
          evidenceRequirementSpan: m.evidenceRequirementSpan
            ? { start: m.evidenceRequirementSpan[0], end: m.evidenceRequirementSpan[1] } : null,
        };
      });

      yield { stage: "embed", jobId, progress: pct() };
      const jobSpans: SpanText[] = reqs.map((r) => ({ text: r.text, span: r.sourceSpan }));
      const jobVectors = jobSpans.length ? await embed(jobSpans.map((x) => x.text)) : [];
      await withTransaction(async (tx) => {
        await insertDocument({
          id: jobId, sessionId, kind: "job", filename: job.name,
          rawText: parsed.text, sanitisedText: clean,
        }, tx);
        await insertRequirements(
          reqs.map((r, i) => ({
            id: reqIds[i], jobDocumentId: jobId, text: r.text, category: r.category,
            sourceSpan: { start: r.sourceSpan[0], end: r.sourceSpan[1] },
          })),
          tx,
        );
        await insertMatches(matchRows, tx);
        await insertJobSummary({ jobDocumentId: jobId, ...summarise(ms) }, tx);
        await insertEmbeddings(jobId, jobSpans, jobVectors, tx);
      });
      done++;
      yield { stage: "job-done", jobId, progress: pct() };
    } catch (e) {
      done++;
      yield { stage: "error", error: `Job ${job.name} failed: ${errMsg(e)}`, progress: pct() };
    }
  }
  yield { stage: "done", progress: 100 };
}

const errMsg = (e: unknown) => (e instanceof Error ? e.message : String(e));
