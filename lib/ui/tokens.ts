/**
 * Caliber design tokens (JS mirror). app/globals.css custom properties are the
 * source of truth for styling; these values exist for JS consumers (motion,
 * SVG). test/ui/tokens.test.ts fails if the two drift apart.
 *
 * Identity: bold editorial — Soft White canvas, Jet Black ink, Flame Orange as
 * the single brand/interactive accent ("you" / active / primary action), used
 * confidently but not on verdicts. Verdict colors stay a distinct semantic trio
 * (green / amber / red), always paired with a text/shape cue (never color-only).
 */
export const tokens = {
  canvas: "#FFFFFF", // Soft White
  panel: "#FFFFFF",
  border: "#E5E5E5",
  fg: "#0A0A0A", // Jet Black
  fgMuted: "#595959", // ~7:1 on white
  accent: "#FE5101", // Flame Orange
  verdict: { met: "#15803D", partial: "#B45309", missing: "#DC2626" },
} as const;

/** Dark-mode counterparts (applied via the `.dark` class on <html>). */
export const darkTokens = {
  canvas: "#0A0A0A", // Jet Black
  panel: "#141414",
  border: "#262626",
  fg: "#FAFAFA",
  fgMuted: "#A3A3A3",
  accent: "#FE5101", // Flame Orange
  verdict: { met: "#4ADE80", partial: "#FBBF24", missing: "#F87171" },
} as const;

export type VerdictKey = keyof typeof tokens.verdict;
