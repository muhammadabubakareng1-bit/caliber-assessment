import { NextResponse } from "next/server";
import { ping } from "@/lib/db/repositories/health";

export const dynamic = "force-dynamic";

export async function GET() {
  const db = await ping();
  return NextResponse.json({ ok: true, db });
}
