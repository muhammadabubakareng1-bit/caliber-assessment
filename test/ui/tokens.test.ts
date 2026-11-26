import { test, expect } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";
import { tokens, darkTokens } from "@/lib/ui/tokens";

test("exported tokens match the documented identity values", () => {
  expect(tokens.canvas).toBe("#FFFFFF");
  expect(tokens.panel).toBe("#FFFFFF");
  expect(tokens.border).toBe("#E5E5E5");
  expect(tokens.accent).toBe("#FE5101");
  expect(tokens.verdict.met).toBe("#15803D");
  expect(tokens.verdict.partial).toBe("#B45309");
  expect(tokens.verdict.missing).toBe("#DC2626");
});

test("globals.css custom properties stay in sync with tokens.ts", () => {
  const css = readFileSync(path.resolve(__dirname, "../../app/globals.css"), "utf8");
  const block = (sel: string) =>
    css.match(new RegExp(`${sel}\\s*\\{([^}]*)\\}`))?.[1] ?? "";
  const root = block(":root").toLowerCase();
  const dark = block("\\.dark").toLowerCase();
  const pairs: [string, string][] = [
    ["--canvas", tokens.canvas], ["--panel", tokens.panel],
    ["--border", tokens.border], ["--accent", tokens.accent],
    ["--met", tokens.verdict.met], ["--partial", tokens.verdict.partial],
    ["--missing", tokens.verdict.missing], ["--fg", tokens.fg],
    ["--fg-muted", tokens.fgMuted],
  ];
  for (const [v, hex] of pairs) expect(root).toContain(`${v}: ${hex.toLowerCase()}`);
  // dark variant mirrors darkTokens
  expect(dark).toContain(`--canvas: ${darkTokens.canvas.toLowerCase()}`);
  expect(dark).toContain(`--accent: ${darkTokens.accent.toLowerCase()}`);
  expect(dark).toContain(`--fg: ${darkTokens.fg.toLowerCase()}`);
});
