import { cookies } from "next/headers";
import { generateQuestions } from "@/lib/interview/generate";
import { getJobDetail, UUID } from "@/lib/job-detail";
import { withTraceContext } from "@/lib/obs/trace";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 120;

async function handle(jobId: unknown) {
  if (typeof jobId !== "string" || !UUID.test(jobId)) {
    return Response.json({ error: "Invalid jobId." }, { status: 400 });
  }
  const sid = (await cookies()).get("session_id")?.value;
  if (!sid || !UUID.test(sid)) return Response.json({ error: "No session. Upload a resume first." }, { status: 400 });
  if (!(await getJobDetail(sid, jobId))) return Response.json({ error: "Not found" }, { status: 404 });
  try {
    const questions = await withTraceContext({ sessionId: sid, kind: "interview" }, () => generateQuestions(sid, jobId));
    return Response.json({ questions });
  } catch {
    return Response.json({ error: "Question generation failed." }, { status: 500 });
  }
}

export async function GET(req: Request) {
  return handle(new URL(req.url).searchParams.get("jobId"));
}

export async function POST(req: Request) {
  let body: { jobId?: unknown };
  try { body = await req.json(); } catch { return Response.json({ error: "Expected JSON body." }, { status: 400 }); }
  return handle(body.jobId);
}
