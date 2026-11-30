import { cookies } from "next/headers";
import { listRecentTraces } from "@/lib/db/repositories/traces";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function GET(req: Request) {
  const sessionId = (await cookies()).get("session_id")?.value;
  if (!sessionId || !UUID.test(sessionId)) return Response.json({ traces: [] });
  const raw = Number(new URL(req.url).searchParams.get("limit"));
  const limit = Number.isFinite(raw) && raw >= 1 ? Math.min(Math.floor(raw), 100) : 20;
  const rows = await listRecentTraces(sessionId, limit);
  return Response.json({ traces: rows });
}
