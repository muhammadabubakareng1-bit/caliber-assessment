import { cookies } from "next/headers";
import { answer, ChatError } from "@/lib/chat/answer";
import { withTraceContext } from "@/lib/obs/trace";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 120;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Streams Server-Sent Events: `data: {"type":"text","delta":"..."}` per chunk,
 * then a final `data: {"type":"citations","citations":[...]}`, then `data: [DONE]`.
 */
export async function POST(req: Request) {
  let body: { question?: unknown; jobId?: unknown };
  try {
    body = await req.json();
  } catch {
    return Response.json({ error: "Expected JSON body." }, { status: 400 });
  }
  if (typeof body.question !== "string" || !body.question.trim()) {
    return Response.json({ error: "Question must not be empty." }, { status: 400 });
  }
  let jobId: string | undefined;
  if (body.jobId !== undefined && body.jobId !== null) {
    if (typeof body.jobId !== "string" || !UUID.test(body.jobId)) {
      return Response.json({ error: "Invalid jobId." }, { status: 400 });
    }
    jobId = body.jobId;
  }
  const sessionId = (await cookies()).get("session_id")?.value;
  if (!sessionId || !UUID.test(sessionId)) {
    return Response.json({ error: "No session. Upload a resume first." }, { status: 400 });
  }

  let result;
  try {
    result = await withTraceContext({ sessionId, kind: "chat-gate" }, () =>
      answer(sessionId, body.question as string, jobId, { signal: req.signal }),
    );
  } catch (e) {
    if (e instanceof ChatError) {
      return Response.json({ error: e.message }, { status: e.status });
    }
    throw e;
  }

  const enc = new TextEncoder();
  const send = (o: unknown) => enc.encode(`data: ${JSON.stringify(o)}\n\n`);
  let aborted = false;
  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      const emit = (chunk: Uint8Array) => {
        if (aborted) return;
        try {
          controller.enqueue(chunk);
        } catch {
          aborted = true;
        }
      };
      const done = enc.encode("data: [DONE]\n\n");
      try {
        for await (const delta of result.textStream) {
          if (aborted) break;
          emit(send({ type: "text", delta }));
        }
        if (result.error() != null) {
          emit(send({ type: "error", error: "Answer generation failed." }));
        } else {
          emit(send({ type: "citations", citations: result.citations }));
        }
      } catch {
        emit(send({ type: "error", error: "Answer generation failed." }));
      }
      emit(done);
      try {
        controller.close();
      } catch {
        /* already closed by client disconnect */
      }
    },
    cancel() {
      aborted = true;
    },
  });
  return new Response(stream, {
    headers: { "Content-Type": "text/event-stream", "Cache-Control": "no-cache" },
  });
}
