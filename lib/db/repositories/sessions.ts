import { eq } from "drizzle-orm";
import { db } from "@/db/client";
import { sessions } from "@/db/schema";

export async function createSession(): Promise<string> {
  const [row] = await db.insert(sessions).values({}).returning({ id: sessions.id });
  return row.id;
}

export async function sessionExists(id: string): Promise<boolean> {
  const [row] = await db.select({ id: sessions.id }).from(sessions).where(eq(sessions.id, id));
  return !!row;
}
