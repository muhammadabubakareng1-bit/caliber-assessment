import { cookies } from "next/headers";
import { getJobDetail, UUID } from "@/lib/job-detail";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const sid = (await cookies()).get("session_id")?.value;
  if (!sid || !UUID.test(sid) || !UUID.test(id)) return Response.json({ error: "Not found" }, { status: 404 });
  const detail = await getJobDetail(sid, id);
  return detail ? Response.json(detail) : Response.json({ error: "Not found" }, { status: 404 });
}
