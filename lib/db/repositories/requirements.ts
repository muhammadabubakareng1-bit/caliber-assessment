import { db } from "@/db/client";
import { requirements } from "@/db/schema";
import type { Executor } from "./executor";

export type NewRequirement = typeof requirements.$inferInsert;

export async function insertRequirements(rows: NewRequirement[], exec: Executor = db): Promise<void> {
  if (rows.length === 0) return;
  await exec.insert(requirements).values(rows);
}
