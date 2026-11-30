import { db } from "@/db/client";
import { profiles } from "@/db/schema";
import type { Executor } from "./executor";

type ProfileData = typeof profiles.$inferInsert["dataJsonb"];

export async function insertProfile(documentId: string, data: ProfileData, exec: Executor = db): Promise<void> {
  await exec.insert(profiles).values({ documentId, dataJsonb: data });
}
