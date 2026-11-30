import { db } from "@/db/client";

/** Anything that can run writes: the global db or a transaction handle. */
export type Executor = Pick<typeof db, "insert" | "delete">;

/** Run fn atomically; repository writes called with `tx` commit/rollback together. */
export function withTransaction<T>(fn: (tx: Executor) => Promise<T>): Promise<T> {
  return db.transaction(async (tx) => fn(tx));
}
