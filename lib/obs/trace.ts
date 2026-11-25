import { AsyncLocalStorage } from "node:async_hooks";
import { db } from "@/db/client";
import { traces } from "@/db/schema";
import type { Usage } from "@/lib/llm/client";

export type TraceContext = { sessionId: string; kind: string };
const als = new AsyncLocalStorage<TraceContext>();

/** Run fn with a trace context; LLM calls inside are traced. No context => tracing is a no-op. */
export function withTraceContext<T>(ctx: TraceContext, fn: () => T): T {
  return als.run(ctx, fn);
}
export const getTraceContext = () => als.getStore();

export type TraceInput = Usage & { kind: string; prompt: string; retrieved?: unknown };

export async function recordTrace(sessionId: string, t: TraceInput): Promise<void> {
  await db.insert(traces).values({
    sessionId,
    kind: t.kind,
    model: t.model,
    prompt: t.prompt,
    inputTokens: t.inputTokens,
    outputTokens: t.outputTokens,
    costUsd: t.costUsd,
    latencyMs: t.latencyMs,
    retrievedJsonb: t.retrieved ?? null,
  });
}

/** Fire-and-forget safe trace using the ambient context; never throws. */
export async function traceFromContext(
  t: Omit<TraceInput, "kind">,
  ctx: TraceContext | undefined = getTraceContext(),
): Promise<void> {
  if (!ctx) return;
  try {
    await recordTrace(ctx.sessionId, { ...t, kind: ctx.kind });
  } catch (e) {
    console.warn(`[obs] trace write failed: ${e instanceof Error ? e.message : e}`);
  }
}
