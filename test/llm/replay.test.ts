import { describe, expect, test, beforeEach, afterEach } from "vitest";
import { z } from "zod";
import { MockLanguageModelV4 } from "ai/test";
import {
  generateStructured,
  generateStructuredWithModel,
} from "@/lib/llm/client";
import { writeFixture, fixturePath, llmMode } from "@/lib/llm/replay";
import { rmSync } from "node:fs";

const schema = z.object({ title: z.string(), n: z.number() });
const key = { system: "sys", input: "in", model: "test/model" };
const usage = {
  inputTokens: { total: 10, noCache: 10, cacheRead: undefined, cacheWrite: undefined },
  outputTokens: { total: 5, text: 5, reasoning: undefined },
};
const reply = (text: string) => async () => ({
  content: [{ type: "text" as const, text }],
  finishReason: { unified: "stop" as const, raw: undefined },
  usage,
  warnings: [],
});

describe("llm replay", () => {
  beforeEach(() => {
    process.env.LLM_MODE = "replay";
  });
  afterEach(() => {
    rmSync(fixturePath({ ...key, input: "recorded" }), { force: true });
    delete process.env.LLM_MODE;
  });

  test("replay mode returns recorded response deterministically", async () => {
    const k = { ...key, input: "recorded" };
    const recorded = { model: "test/model", inputTokens: 1, outputTokens: 2, costUsd: 0, latencyMs: 3 };
    writeFixture({ key: k, data: { title: "x", n: 1 }, usage: recorded });
    const a = await generateStructured({ ...k, schema });
    const b = await generateStructured({ ...k, schema });
    expect(a).toEqual(b);
    expect(a.data).toEqual({ title: "x", n: 1 });
    expect(a.usage).toEqual(recorded);
  });

  test("missing fixture throws a clear error", async () => {
    await expect(
      generateStructured({ ...key, input: "never-recorded", schema }),
    ).rejects.toThrow(/fixture missing/i);
  });

  test("invalid JSON triggers one repair retry then succeeds", async () => {
    const texts = ["not json {", '{"title":"ok","n":2}'];
    const model = new MockLanguageModelV4({
      doGenerate: async (opts) => reply(texts.shift()!)(),
    });
    const r = await generateStructuredWithModel(model, { ...key, schema });
    expect(r.data).toEqual({ title: "ok", n: 2 });
    expect(model.doGenerateCalls).toHaveLength(2);
    expect(r.usage.inputTokens).toBe(20); // failed attempt usage included
  });

  test("persistent invalid output throws after exactly one retry", async () => {
    const model = new MockLanguageModelV4({ doGenerate: reply("nope") });
    await expect(
      generateStructuredWithModel(model, { ...key, schema }),
    ).rejects.toThrow();
    expect(model.doGenerateCalls).toHaveLength(2);
  });

  test("LLM_MODE defaults to replay under test", () => {
    delete process.env.LLM_MODE;
    expect(llmMode()).toBe("replay");
  });

  test("invalid LLM_MODE throws", () => {
    process.env.LLM_MODE = "bogus";
    expect(() => llmMode()).toThrow(/Invalid LLM_MODE/);
  });
});
