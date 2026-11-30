import { pool } from "@/db/client";

/** Health check: true when the database answers SELECT 1. */
export async function ping(): Promise<boolean> {
  try {
    await pool.query("SELECT 1");
    return true;
  } catch {
    return false;
  }
}
