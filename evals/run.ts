import { config } from "@/lib/config";
import "./setup";
import path from "node:path";
import { CASES, type EvalCase } from "./cases";
import type { EvalEnv } from "./env";

export type Row = { id: string; dimension: string; expected: string; actual: string; pass: boolean; liveOnly?: boolean };

export function formatTable(rows: Row[], replay = false): string {
  const cols = ["case", "dimension", "expected", "actual", "result"];
  const data = rows.map((r) => [r.id, r.dimension, r.expected, r.actual, r.pass ? (r.liveOnly && replay ? "PASS*" : "PASS") : "FAIL"]);
  const w = cols.map((c, i) => Math.max(c.length, ...data.map((d) => d[i].length)));
  const line = (cells: string[]) => cells.map((c, i) => c.padEnd(w[i])).join(" | ");
  return [line(cols), w.map((n) => "-".repeat(n)).join("-+-"), ...data.map(line)].join("\n");
}

/**
 * Run cases sequentially. A throwing case is a FAIL (actual = the error), never a crash.
 * Returns the process exit code: 0 only if every case passed.
 */
export async function runEval(
  cases: EvalCase[],
  env: EvalEnv,
  opts: { print?: (s: string) => void; replay?: boolean } = {},
): Promise<{ rows: Row[]; exitCode: number }> {
  const rows: Row[] = [];
  for (const c of cases) {
    let actual: string;
    try {
      actual = await c.run(env);
    } catch (e) {
      actual = `ERROR: ${e instanceof Error ? e.message.split("\n")[0] : String(e)}`;
    }
    rows.push({ id: c.id, dimension: c.dimension, expected: c.expected, actual, pass: actual === c.expected, liveOnly: c.liveOnly });
  }
  const failed = rows.filter((r) => !r.pass).length;
  const replay = opts.replay ?? false;
  const starred = replay ? rows.filter((r) => r.liveOnly && r.pass).length : 0;
  opts.print?.(
    `${formatTable(rows, replay)}\n\n${rows.length - failed}/${rows.length} passed (${failed} failed)` +
      (starred ? `\n* ${starred} case(s) marked PASS* assert model behaviour (injection / refuse-to-invent): in replay they only echo scripted fixtures; run \`pnpm eval:live\` for real behaviour.` : ""),
  );
  return { rows, exitCode: failed === 0 ? 0 : 1 };
}

export async function main() {
  // Replay (authored/scripted fixtures unless re-recorded via `pnpm eval:record`; keyless, deterministic) unless the caller opts into live.
  config.setDefaults({ llmMode: "replay" });
  const mode = config.llmMode();
  const replay = mode === "replay";
  console.log(`LLM_MODE=${mode}`);
  if (replay) console.log("replay uses scripted fixtures - plumbing/regression gate only; run `pnpm eval:live` for real model behaviour.\n");
  // Test hook: run an injected case module against a stub env (no DB/LLM) to exercise the exit path.
  const hook = config.evalCasesModule();
  const cases: EvalCase[] = hook ? (await import(path.resolve(hook))).CASES : CASES;
  const env: EvalEnv = hook
    ? ({ close: async () => {} } as unknown as EvalEnv)
    : await (await import("./env")).createEnv();
  try {
    const { exitCode } = await runEval(cases, env, { print: console.log, replay });
    process.exitCode = exitCode;
  } finally {
    await env.close();
  }
}

if (process.argv[1] && /evals[\\/]run\.[cm]?[jt]s$/.test(process.argv[1])) {
  main().catch((e) => {
    console.error(e);
    process.exit(1);
  });
}
