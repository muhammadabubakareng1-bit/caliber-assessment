import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const ROOT = path.resolve(__dirname, "../..");
const FORBIDDEN = /(?:from\s+|import\s*\(\s*|import\s+|require\s*\(\s*)["'](@\/db\/client|@\/db\/schema|drizzle-orm(?:\/[^"']*)?|pg)["']/;

function walk(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    const p = path.join(dir, name);
    if (statSync(p).isDirectory()) walk(p, out);
    else if (/\.tsx?$/.test(name)) out.push(p);
  }
  return out;
}

describe("data-access boundary", () => {
  it("only lib/db/ imports the db client, schema, drizzle-orm or pg", () => {
    const files = [...walk(path.join(ROOT, "lib")), ...walk(path.join(ROOT, "app"))]
      .filter((f) => !f.startsWith(path.join(ROOT, "lib", "db") + path.sep));
    expect(files.length).toBeGreaterThan(0);
    const offenders = files
      .filter((f) => FORBIDDEN.test(readFileSync(f, "utf8")))
      .map((f) => path.relative(ROOT, f));
    expect(offenders).toEqual([]);
  });
});
