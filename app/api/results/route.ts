import { cookies } from "next/headers";
import { getResults } from "@/lib/results";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function GET() {
  const id = (await cookies()).get("session_id")?.value;
  if (!id || !UUID.test(id)) return Response.json({ jobs: [] });
  return Response.json({ jobs: await getResults(id) });
}
