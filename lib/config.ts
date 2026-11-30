/**
 * The single place configuration is read. Nothing else in the repo touches
 * `process.env`.
 *
 * - Stable values are parsed/validated once at module load (zod).
 * - Values tests/scripts flip at runtime (LLM mode, fixture dir, record flag)
 *   are exposed as functions that read the environment at call time.
 */
import { existsSync } from "node:fs";
import path from "node:path";
import { z } from "zod";

// Load .env so standalone scripts (run via tsx) pick up keys such as
// OPENROUTER_API_KEY. Next.js loads .env for the app automatically, but
// tsx/node do not. Real environment variables win; a missing or malformed
// .env never crashes the process.
if (existsSync(".env")) {
  try {
    process.loadEnvFile(".env");
  } catch {
    // ignore: fall back to real environment variables
  }
}

export type Price = { input: number; output: number };

/**
 * Price table: USD per 1M tokens, keyed by OpenRouter model id.
 * Approximate list prices; override/extend via env LLM_PRICES_JSON, e.g.
 *   LLM_PRICES_JSON='{"vendor/model":{"input":1,"output":4}}'
 * Unknown model => costUsd 0 (a warning is logged once per model).
 */
export const DEFAULT_PRICES: Record<string, Price> = {
  "openai/gpt-4o": { input: 2.5, output: 10 },
  "openai/gpt-4o-mini": { input: 0.15, output: 0.6 },
  "google/gemini-2.5-flash": { input: 0.3, output: 2.5 },
};

const DEFAULT_DATABASE_URL = "postgres://caliber:caliber@localhost:5436/caliber";
const DEFAULT_MODEL = "openai/gpt-4o-mini";

// Empty strings count as unset (matches the previous `||` / `??` handling).
const optional = z.preprocess(
  (v) => (v === "" ? undefined : v),
  z.string().optional(),
);

const envSchema = z.object({
  DATABASE_URL: optional,
  EXTRACTION_MODEL: optional,
  CHAT_MODEL: optional,
  MATCH_MODEL: optional,
  INTERVIEW_MODEL: optional,
  OPENROUTER_API_KEY: optional,
  HF_CACHE_DIR: optional,
  LLM_PRICES_JSON: optional,
  NODE_ENV: optional,
});

const priceSchema = z.record(
  z.string(),
  z.object({ input: z.number(), output: z.number() }),
);

function parsePrices(raw: string | undefined): Record<string, Price> {
  if (!raw) return { ...DEFAULT_PRICES };
  try {
    return { ...DEFAULT_PRICES, ...priceSchema.parse(JSON.parse(raw)) };
  } catch (e) {
    console.warn(`[llm] invalid LLM_PRICES_JSON, using defaults: ${e}`);
    return { ...DEFAULT_PRICES };
  }
}

const env = envSchema.parse(process.env);

export type LlmMode = "live" | "replay";

// Programmatic defaults/overrides for scripts (evals) that must not write env.
const scriptDefaults: { llmMode?: LlmMode; fixtureDir?: string } = {};
const scriptForced: { llmMode?: LlmMode } = {};

export const config = {
  databaseUrl: env.DATABASE_URL ?? DEFAULT_DATABASE_URL,
  extractionModel: env.EXTRACTION_MODEL ?? DEFAULT_MODEL,
  chatModel: env.CHAT_MODEL ?? env.MATCH_MODEL ?? DEFAULT_MODEL,
  matchModel: env.MATCH_MODEL ?? env.EXTRACTION_MODEL ?? DEFAULT_MODEL,
  interviewModel: env.INTERVIEW_MODEL ?? env.MATCH_MODEL ?? DEFAULT_MODEL,
  openrouterApiKey: env.OPENROUTER_API_KEY,
  hfCacheDir: env.HF_CACHE_DIR,
  isProduction: env.NODE_ENV === "production",
  prices: parsePrices(env.LLM_PRICES_JSON),
  maxJobs: 10,
  maxFileBytes: 5 * 1024 * 1024,

  /** Live-read: 'replay' under test runners by default, otherwise 'live'. */
  llmMode(): LlmMode {
    if (scriptForced.llmMode) return scriptForced.llmMode;
    const m = process.env.LLM_MODE;
    if (m === "live") return "live";
    if (m === "replay") return "replay";
    if (m === undefined || m === "") {
      if (scriptDefaults.llmMode) return scriptDefaults.llmMode;
      return process.env.VITEST || process.env.NODE_ENV === "test"
        ? "replay"
        : "live";
    }
    throw new Error(`Invalid LLM_MODE "${m}" (expected "live" or "replay")`);
  },

  /** Live-read: LLM_FIXTURE_DIR, else the script default, else test/fixtures/llm. */
  fixtureDir(): string {
    return (
      process.env.LLM_FIXTURE_DIR ??
      scriptDefaults.fixtureDir ??
      path.resolve(process.cwd(), "test/fixtures/llm")
    );
  },

  /** Live-read: LLM_RECORD=1. */
  record(): boolean {
    return process.env.LLM_RECORD === "1";
  },

  /** Live-read: eval test hook, path to an injected cases module. */
  evalCasesModule(): string | undefined {
    return process.env.EVAL_CASES_MODULE || undefined;
  },

  /** Defaults used when the corresponding env var is unset (eval scripts). */
  setDefaults(d: { llmMode?: LlmMode; fixtureDir?: string }): void {
    Object.assign(scriptDefaults, d);
  },

  /** Force the LLM mode regardless of env (e.g. fixture authoring). */
  forceLlmMode(mode: LlmMode): void {
    scriptForced.llmMode = mode;
  },
};
