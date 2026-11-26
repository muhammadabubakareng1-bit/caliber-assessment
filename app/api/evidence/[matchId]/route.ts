import { cookies } from "next/headers";
import { getEvidence, UUID } from "@/lib/job-detail";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(_req: Request, { params }: { params: Promise<{ matchId: string }> }) {
  const { matchId } = await params;
  const sid = (await cookies()).get("session_id")?.value;
  if (!sid || !UUID.test(sid) || !UUID.test(matchId)) return Response.json({ error: "Not found" }, { status: 404 });
  const ev = await getEvidence(sid, matchId);
  return ev ? Response.json(ev) : Response.json({ error: "Not found" }, { status: 404 });
}
