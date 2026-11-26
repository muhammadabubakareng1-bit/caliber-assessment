// @vitest-environment node
import { spawnSync } from "node:child_process";
import path from "node:path";
import { describe, expect, test } from "vitest";
import { runEval, formatTable } from "@/evals/run";
import type { EvalCase } from "@/evals/cases";
import type { EvalEnv } from "@/evals/env";

const env = {} as EvalEnv;
const pass: EvalCase = { id: "ok", dimension: "verdict", expected: "met", run: async () => "met" };
const fail: EvalCase = { id: "bad", dimension: "verdict", expected: "met", run: async () => "missing" };
const boom: EvalCase = { id: "boom", dimension: "verdict", expected: "met", run: async () => { throw new Error("kaput"); } };

describe("eval runner", () => {
  test("eval runner reports pass/fail and exits non-zero on a failure", async () => {
    const out: string[] = [];
    const bad = await runEval([pass, fail], env, { print: (s) => out.push(s) });
    expect(bad.exitCode).not.toBe(0);
    expect(bad.rows.map((r) => r.pass)).toEqual([true, false]);
    expect(out.join("\n")).toMatch(/bad .*FAIL/);
    expect(out.join("\n")).toContain("1/2 passed");

    const good = await runEval([pass], env);
    expect(good.exitCode).toBe(0);
  });

  test("a throwing case is a failing row, not a crash", async () => {
    const r = await runEval([boom], env);
    expect(r.exitCode).not.toBe(0);
    expect(r.rows[0].actual).toContain("kaput");
    expect(formatTable(r.rows)).toContain("FAIL");
  });
});

describe("eval CLI process exit", () => {
  const run = (mod: string) =>
    spawnSync(path.resolve("node_modules/.bin/tsx"), ["evals/run.ts"], {
      env: { ...process.env, LLM_MODE: "replay", EVAL_CASES_MODULE: mod },
      encoding: "utf8",
    });

  test("child process exits non-zero when a case fails, with a FAIL row and replay banner", () => {
    const r = run("test/evals/failing-cases.ts");
    expect(r.status).not.toBe(0);
    expect(r.stdout).toMatch(/deliberately failing .*FAIL/);
    expect(r.stdout).toContain("scripted fixtures");
  }, 60_000);

  test("child process exits zero when all cases pass", () => {
    const r = run("test/evals/passing-cases.ts");
    expect(r.status).toBe(0);
  }, 60_000);
});
