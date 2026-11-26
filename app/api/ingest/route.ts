import { cookies } from "next/headers";
import { createSession, db } from "@/db/client";
import { sessions } from "@/db/schema";
import { eq } from "drizzle-orm";
import { withTraceContext } from "@/lib/obs/trace";
import { runIngest, type IngestFile } from "@/lib/ingest/pipeline";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 300;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

async function toIngestFile(f: File): Promise<IngestFile> {
  return { name: f.name, mime: f.type, buffer: Buffer.from(await f.arrayBuffer()) };
}

async function resolveSession(): Promise<{ id: string; created: boolean }> {
  const jar = await cookies();
  const existing = jar.get("session_id")?.value;
  if (existing && UUID.test(existing)) {
    const [row] = await db.select({ id: sessions.id }).from(sessions).where(eq(sessions.id, existing));
    if (row) return { id: row.id, created: false };
  }
  return { id: await createSession(), created: true };
}

export async function POST(req: Request) {
  let form: FormData;
  try {
    form = await req.formData();
  } catch {
    return Response.json({ error: "Expected multipart form data." }, { status: 400 });
  }
  const resumeEntry = form.get("resume");
  const jobEntries = form.getAll("jobs").filter((v): v is File => typeof v !== "string");
  if (!(resumeEntry instanceof File) || jobEntries.length === 0) {
    return Response.json({ error: "Provide one 'resume' file and at least one 'jobs' file." }, { status: 400 });
  }
  const files = {
    resume: await toIngestFile(resumeEntry),
    jobs: await Promise.all(jobEntries.map(toIngestFile)),
  };
  const session = await resolveSession();

  const enc = new TextEncoder();
  let closed = false;
  const send = (c: ReadableStreamDefaultController, ev: unknown) => {
    if (closed) return;
    try { c.enqueue(enc.encode(`data: ${JSON.stringify(ev)}\n\n`)); } catch { closed = true; }
  };
  const stream = new ReadableStream({
    async start(controller) {
      try {
        await withTraceContext({ sessionId: session.id, kind: "ingest" }, async () => {
          for await (const ev of runIngest(session.id, files)) {
            if (closed) break;
            send(controller, ev);
          }
        });
      } catch (e) {
        send(controller, { stage: "error", fatal: true, error: e instanceof Error ? e.message : String(e) });
      } finally {
        if (!closed) { closed = true; try { controller.close(); } catch { /* already closed */ } }
      }
    },
    cancel() { closed = true; },
  });

  const headers = new Headers({
    "content-type": "text/event-stream",
    "cache-control": "no-cache, no-transform",
    connection: "keep-alive",
  });
  if (session.created) {
    headers.append(
      "set-cookie",
      `session_id=${session.id}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${60 * 60 * 24 * 30}`,
    );
  }
  return new Response(stream, { headers });
}
