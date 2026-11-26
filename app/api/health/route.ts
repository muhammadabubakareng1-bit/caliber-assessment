import { NextResponse } from "next/server";
import { pool } from "@/db/client";

export const dynamic = "force-dynamic";

export async function GET() {
  let db = false;
  try {
    await pool.query("SELECT 1");
    db = true;
  } catch {
    db = false;
  }
  return NextResponse.json({ ok: true, db });
}
