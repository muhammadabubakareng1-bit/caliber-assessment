"use client";

import { Check, ChevronRight, Circle, Minus, Triangle, X, Diamond, type LucideIcon } from "lucide-react";
import type { FitBand, JobSummary } from "@/lib/match/summary";

const BAND_ORDER: Record<FitBand, number> = { strong: 0, moderate: 1, stretch: 2 };

/** Each band gets a distinct shape + label; color is a thin accent only. */
const BAND: Record<FitBand, { label: string; Icon: LucideIcon; color: string }> = {
  strong: { label: "Strong", Icon: Circle, color: "var(--met)" },
  moderate: { label: "Moderate", Icon: Diamond, color: "var(--partial)" },
  stretch: { label: "Stretch", Icon: Triangle, color: "var(--missing)" },
};

const COUNTS: { key: "metCount" | "partialCount" | "missingCount"; label: string; Icon: LucideIcon; cls: string }[] = [
  { key: "metCount", label: "met", Icon: Check, cls: "verdict-met" },
  { key: "partialCount", label: "partial", Icon: Minus, cls: "verdict-partial" },
  { key: "missingCount", label: "missing", Icon: X, cls: "verdict-missing" },
];

export function sortJobs(jobs: JobSummary[]): JobSummary[] {
  return [...jobs].sort(
    (a, b) =>
      BAND_ORDER[a.band] - BAND_ORDER[b.band] ||
      b.metCount - a.metCount ||
      a.title.localeCompare(b.title) ||
      a.jobId.localeCompare(b.jobId),
  );
}

/** Ranked cross-job comparison: best fit first. */
export function Overview({ jobs, onSelect }: { jobs: JobSummary[]; onSelect: (jobId: string) => void }) {
  const sorted = sortJobs(jobs);
  return (
    <ol aria-label="Jobs ranked by fit" style={{ listStyle: "none", margin: 0, padding: 0 }} className="panel">
      {sorted.map((j, i) => {
        const b = BAND[j.band];
        return (
          <li key={j.jobId} className={i < sorted.length - 1 ? "hairline-b" : undefined}>
            <button
              type="button"
              className="overview-row"
              onClick={() => onSelect(j.jobId)}
              aria-label={`${j.title}, ${b.label} fit, ${j.metCount} met, ${j.partialCount} partial, ${j.missingCount} missing`}
              style={{
                all: "unset", boxSizing: "border-box", cursor: "pointer", width: "100%",
                display: "grid", gridTemplateColumns: "28px 1fr auto auto", alignItems: "center",
                gap: 16, padding: "16px", borderLeft: `2px solid ${b.color}`,
              }}
            >
              <span className="mono t-caption">
                {String(i + 1).padStart(2, "0")}
              </span>
              <span data-title className="t-sm" style={{ fontWeight: 600, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                {j.title}
              </span>
              <span className="t-sm" style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
                <b.Icon size={12} strokeWidth={1.5} color={b.color} aria-hidden />
                {b.label}
              </span>
              <span className="t-sm" style={{ display: "inline-flex", alignItems: "center", gap: 16 }}>
                {COUNTS.map(({ key, label, Icon, cls }) => (
                  <span key={key} className={cls} style={{ display: "inline-flex", alignItems: "center", gap: 4 }}>
                    <Icon size={12} strokeWidth={1.5} aria-hidden />
                    <span style={{ color: "var(--fg)" }}><span className="mono">{j[key]}</span> {label}</span>
                  </span>
                ))}
                <ChevronRight size={14} strokeWidth={1.5} color="var(--fg-muted)" aria-hidden />
              </span>
            </button>
          </li>
        );
      })}
    </ol>
  );
}
