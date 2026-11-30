// @vitest-environment node
import { afterAll, beforeAll, describe, expect, test, vi } from "vitest";
import { z } from "zod";
import { eq } from "drizzle-orm";
import { db, pool } from "@/db/client";
import { createSession } from "@/lib/db/repositories/sessions";
import { sessions, traces } from "@/db/schema";
import { generateStructured } from "@/lib/llm/client";
import { writeFixture } from "@/lib/llm/replay";
import { recordTrace, withTraceContext } from "@/lib/obs/trace";

let sid: string;
let otherSid: string;
const cookieState = { id: "" };
vi.mock("next/headers", () => ({
  cookies: async () => ({ get: (k: string) => (k === "session_id" ? { value: cookieState.id } : undefined) }),
}));

const schema = z.object({ ok: z.boolean() });
const key = { system: "trace-sys", input: "trace-in", model: "test/trace-model" };

beforeAll(async () => {
  process.env.LLM_MODE = "replay";
  sid = await createSession();
  otherSid = await createSession();
  cookieState.id = sid;
  writeFixture({
    key,
    data: { ok: true },
    usage: { model: key.model, inputTokens: 11, outputTokens: 7, costUsd: 0.0042, latencyMs: 123 },
  });
});
afterAll(async () => {
  await db.delete(sessions).where(eq(sessions.id, sid));
  await db.delete(sessions).where(eq(sessions.id, otherSid));
  await pool.end();
});

describe("traces", () => {
  test("an LLM call writes a trace with tokens, cost and latency", async () => {
    await withTraceContext({ sessionId: sid, kind: "unit" }, () =>
      generateStructured({ ...key, schema }),
    );
    const rows = await db.select().from(traces).where(eq(traces.sessionId, sid));
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      kind: "unit", model: key.model, inputTokens: 11, outputTokens: 7, costUsd: expect.closeTo(0.0042, 5), latencyMs: 123,
    });
    expect(rows[0].prompt).toContain("trace-sys");
    // no context => no-op
    await generateStructured({ ...key, schema });
    expect(await db.select().from(traces).where(eq(traces.sessionId, sid))).toHaveLength(1);
  });

  test("GET /api/traces returns recent session traces", async () => {
    const u = { model: "m", inputTokens: 1, outputTokens: 1, costUsd: 0, latencyMs: 1 };
    await recordTrace(sid, { ...u, kind: "second", prompt: "p2", retrieved: [1] });
    await recordTrace(otherSid, { ...u, kind: "other", prompt: "px" });
    const { GET } = await import("@/app/api/traces/route");
    const res = await GET(new Request("http://x/api/traces?limit=5"));
    const { traces: rows } = await res.json();
    expect(rows.map((r: { kind: string }) => r.kind)).toEqual(["second", "unit"]);
    const one = await (await GET(new Request("http://x/api/traces?limit=1"))).json();
    expect(one.traces).toHaveLength(1);
  });
});
