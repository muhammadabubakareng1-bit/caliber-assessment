import { and, desc, eq } from "drizzle-orm";
import { db } from "@/db/client";
import { documents } from "@/db/schema";
import type { Executor } from "./executor";

export type NewDocument = {
  id?: string;
  sessionId: string;
  kind: "resume" | "job";
  filename: string;
  rawText: string;
  sanitisedText: string;
};

export async function insertDocument(doc: NewDocument, exec: Executor = db): Promise<string> {
  const [row] = await exec.insert(documents).values(doc).returning({ id: documents.id });
  return row.id;
}

export async function deleteSessionDocuments(sessionId: string, exec: Executor = db): Promise<void> {
  await exec.delete(documents).where(eq(documents.sessionId, sessionId));
}

/** Job document (id + filename) scoped to its session; null if absent. */
export async function getJobTitleInSession(sessionId: string, jobId: string) {
  const [job] = await db
    .select({ id: documents.id, title: documents.filename })
    .from(documents)
    .where(and(eq(documents.id, jobId), eq(documents.sessionId, sessionId), eq(documents.kind, "job")));
  return job ?? null;
}

/** Same as getJobTitleInSession but also returns the sanitised text. */
export async function getJobWithTextInSession(sessionId: string, jobId: string) {
  const [job] = await db
    .select({ id: documents.id, title: documents.filename, sanitisedText: documents.sanitisedText })
    .from(documents)
    .where(and(eq(documents.id, jobId), eq(documents.sessionId, sessionId), eq(documents.kind, "job")));
  return job ?? null;
}

/** Sanitised text of the session's most recent resume; null if none. */
export async function getLatestResumeText(sessionId: string): Promise<string | null> {
  const [resume] = await db
    .select({ sanitisedText: documents.sanitisedText })
    .from(documents)
    .where(and(eq(documents.sessionId, sessionId), eq(documents.kind, "resume")))
    .orderBy(desc(documents.createdAt))
    .limit(1);
  return resume ? resume.sanitisedText : null;
}
