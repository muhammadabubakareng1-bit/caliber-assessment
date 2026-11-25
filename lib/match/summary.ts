import type { Match } from "@/lib/match/schema";

/**
 * Derived per-job fit summary. Pure and deterministic: no model output is
 * consulted for the band, only the match verdicts.
 */

/** Band returned for a job's match set. */
export type FitBand = "strong" | "moderate" | "stretch";

/** Counts and band for one job. The caller adds jobId/title to form a JobSummary. */
export type Summary = {
  metCount: number;
  partialCount: number;
  missingCount: number;
  band: FitBand;
};

/** Summary composed for downstream consumers (e.g. the job list). */
export type JobSummary = Summary & { jobId: string; title: string };

/**
 * Weighted coverage: `met` counts fully, `partial` counts half, `missing`
 * counts zero. Coverage = weighted / total requirements.
 *
 * Thresholds are whole-number percentages compared with integer arithmetic
 * (no floats), so a coverage of exactly the threshold always lands in the
 * higher band.
 */

/** Coverage (in %) at or above which a job is `strong` (and has no missing). */
export const STRONG_MIN_PERCENT = 80;

/** Coverage (in %) at or above which a job is `moderate`. Below this: `stretch`. */
export const MODERATE_MIN_PERCENT = 50;

/**
 * Empty match sets have no requirements to cover, so they are `stretch`
 * with all-zero counts. This is the documented fallback, not a special case
 * of the threshold maths (which would divide by zero).
 */
export const EMPTY_BAND: FitBand = "stretch";

/**
 * Rule: `strong` additionally requires zero `missing` verdicts. A missing
 * requirement is a gap in a must-have, so it caps the band at `moderate`
 * regardless of how much else is covered.
 */

export function summarise(matches: Match[]): Summary {
  let metCount = 0;
  let partialCount = 0;
  let missingCount = 0;
  for (const m of matches) {
    if (m.verdict === "met") metCount++;
    else if (m.verdict === "partial") partialCount++;
    else missingCount++;
  }

  const total = matches.length;
  if (total === 0) {
    return { metCount, partialCount, missingCount, band: EMPTY_BAND };
  }

  // Doubled to keep `partial` (half weight) an integer: 2*met + partial,
  // over 2*total. Coverage% = weighted2 * 100 / denom2.
  const weighted2 = 2 * metCount + partialCount;
  const denom2 = 2 * total;

  let band: FitBand;
  if (weighted2 * 100 >= STRONG_MIN_PERCENT * denom2 && missingCount === 0) {
    band = "strong";
  } else if (weighted2 * 100 >= MODERATE_MIN_PERCENT * denom2) {
    band = "moderate";
  } else {
    band = "stretch";
  }

  return { metCount, partialCount, missingCount, band };
}
