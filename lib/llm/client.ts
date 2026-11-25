import { generateText, NoObjectGeneratedError, Output, type LanguageModel } from "ai";
import { createOpenRouter } from "@openrouter/ai-sdk-provider";
import type { ZodType } from "zod";
import { withReplay } from "./replay";
import { traceFromContext } from "@/lib/obs/trace";

export type Usage = {
  model: string;
  inputTokens: number;
  outputTokens: number;
  costUsd: number;
  latencyMs: number;
};

export type StructuredArgs<T> = {
  system: string;
  input: string;
  schema: ZodType<T>;
  model: string;
};

/**
 * Price table: USD per 1M tokens, keyed by OpenRouter model id.
 * Approximate list prices; override/extend via env LLM_PRICES_JSON, e.g.
 *   LLM_PRICES_JSON='{"vendor/model":{"input":1,"output":4}}'
 * Unknown model => costUsd 0 (a warning is logged once per model).
 */
export const DEFAULT_PRICES: Record<string, { input: number; output: number }> =
  {
    "openai/gpt-4o": { input: 2.5, output: 10 },
    "openai/gpt-4o-mini": { input: 0.15, output: 0.6 },
    "google/gemini-2.5-flash": { input: 0.3, output: 2.5 },
  };

const warned = new Set<string>();

// Parsed once at module load; malformed override falls back to defaults.
const PRICES: Record<string, { input: number; output: number }> = (() => {
  try {
    return {
      ...DEFAULT_PRICES,
      ...(process.env.LLM_PRICES_JSON
        ? JSON.parse(process.env.LLM_PRICES_JSON)
        : {}),
    };
  } catch (e) {
    console.warn(`[llm] invalid LLM_PRICES_JSON, using defaults: ${e}`);
    return { ...DEFAULT_PRICES };
  }
})();

export function computeCost(
  model: string,
  inputTokens: number,
  outputTokens: number,
): number {
  const p = PRICES[model];
  if (!p) {
    if (!warned.has(model)) {
      warned.add(model);
      console.warn(`[llm] no price for model "${model}"; costUsd=0`);
    }
    return 0;
  }
  return (inputTokens * p.input + outputTokens * p.output) / 1_000_000;
}

/**
 * Live core: one call plus ONE bounded repair retry on output
 * parse/schema-validation failure, then throw. Exported for tests so a mock
 * LanguageModel can be injected.
 */
export async function generateStructuredWithModel<T>(
  languageModel: LanguageModel,
  args: StructuredArgs<T>,
): Promise<{ data: T; usage: Usage }> {
  const start = Date.now();
  let inputTokens = 0;
  let outputTokens = 0;

  const attempt = async (input: string) => {
    const r = await generateText({
      model: languageModel,
      system: args.system,
      prompt: input,
      output: Output.object({ schema: args.schema }),
    });
    inputTokens += r.usage.inputTokens ?? 0;
    outputTokens += r.usage.outputTokens ?? 0;
    return r.output as T;
  };

  let data: T;
  try {
    data = await attempt(args.input);
  } catch (err) {
    if (!NoObjectGeneratedError.isInstance(err)) throw err;
    inputTokens += err.usage?.inputTokens ?? 0;
    outputTokens += err.usage?.outputTokens ?? 0;
    data = await attempt(
      `${args.input}\n\nYour previous response was invalid: ${
        (err as Error).message
      }\nReturn ONLY valid JSON matching the required schema.`,
    );
  }

  return {
    data,
    usage: {
      model: args.model,
      inputTokens,
      outputTokens,
      costUsd: computeCost(args.model, inputTokens, outputTokens),
      latencyMs: Date.now() - start,
    },
  };
}

export async function generateStructured<T>(
  args: StructuredArgs<T>,
): Promise<{ data: T; usage: Usage }> {
  const { system, input, model, schema } = args;
  const res = await withReplay<T>(
    { system, input, model },
    async () => {
      const apiKey = process.env.OPENROUTER_API_KEY;
      if (!apiKey) throw new Error("OPENROUTER_API_KEY is not set");
      const openrouter = createOpenRouter({ apiKey });
      return generateStructuredWithModel(openrouter.chat(model), args);
    },
    (d) => schema.parse(d),
  );
  // No-op unless a trace context is active (so keyless/DB-less callers are unaffected).
  await traceFromContext({ ...res.usage, prompt: `${system}\n\n${input}` });
  return res;
}
