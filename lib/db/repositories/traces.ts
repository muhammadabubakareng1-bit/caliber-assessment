import { desc, eq } from "drizzle-orm";
import { db } from "@/db/client";
import { traces } from "@/db/schema";

export type NewTrace = typeof traces.$inferInsert;

export async function insertTrace(row: NewTrace): Promise<void> {
  await db.insert(traces).values(row);
}

export async function listRecentTraces(sessionId: string, limit: number) {
  return db
    .select()
    .from(traces)
    .where(eq(traces.sessionId, sessionId))
    .orderBy(desc(traces.createdAt))
    .limit(limit);
}
