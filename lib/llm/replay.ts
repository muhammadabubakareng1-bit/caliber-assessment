import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { config, type LlmMode } from "@/lib/config";
import type { Usage } from "./client";

/**
 * Record/replay harness for LLM calls.
 *
 * LLM_MODE=replay (default under VITEST/NODE_ENV=test; otherwise default is live): look up fixture by sha256({system,input,model});
 *   a missing fixture throws (tests are deterministic and keyless).
 * LLM_MODE=live: call the real model; if LLM_RECORD=1, write the fixture.
 *
 * Fixtures hold the validated `data` plus the `usage` of the recorded call.
 */
export type FixtureKey = { system: string; input: string; model: string };
export type Fixture = { key: FixtureKey; data: unknown; usage: Usage };

export type { LlmMode };

export const llmMode = (): LlmMode => config.llmMode();

export const fixtureDir = (): string => config.fixtureDir();

export function fixtureHash(key: FixtureKey): string {
  const { system, input, model } = key;
  return createHash("sha256")
    .update(JSON.stringify({ system, input, model }))
    .digest("hex");
}

export function fixturePath(key: FixtureKey): string {
  return path.join(fixtureDir(), `${fixtureHash(key)}.json`);
}

export function readFixture(key: FixtureKey): Fixture {
  const file = fixturePath(key);
  if (!existsSync(file)) {
    throw new Error(
      `LLM replay fixture missing: ${file}\n` +
        `Record it with LLM_MODE=live LLM_RECORD=1 (needs OPENROUTER_API_KEY), or set LLM_MODE=live.`,
    );
  }
  return JSON.parse(readFileSync(file, "utf8")) as Fixture;
}

export function writeFixture(fixture: Fixture): string {
  const file = fixturePath(fixture.key);
  mkdirSync(path.dirname(file), { recursive: true });
  writeFileSync(file, JSON.stringify(fixture, null, 2) + "\n");
  return file;
}

/** Route a call through replay or live (optionally recording). */
export async function withReplay<T>(
  key: FixtureKey,
  live: () => Promise<{ data: T; usage: Usage }>,
  parse: (data: unknown) => T,
): Promise<{ data: T; usage: Usage }> {
  if (llmMode() === "replay") {
    const fx = readFixture(key);
    return { data: parse(fx.data), usage: fx.usage };
  }
  const result = await live();
  if (config.record()) {
    writeFixture({ key, data: result.data, usage: result.usage });
  }
  return result;
}
