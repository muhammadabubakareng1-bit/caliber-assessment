"use client";

import { useState, type CSSProperties } from "react";
import { Check, Minus, X } from "lucide-react";

const CONTEXT = 140;

const VERDICT = {
  met: { label: "Met", v: "--met", Icon: Check },
  partial: { label: "Partial", v: "--partial", Icon: Minus },
  missing: { label: "Missing", v: "--missing", Icon: X },
} as const;
type Verdict = keyof typeof VERDICT;

/** Renders a window of `text` around [start,end) with exactly that slice in <mark>. */
function Highlighted({
  text, span, testId, full, markVar,
}: { text: string; span: [number, number]; testId: string; full: boolean; markVar: string }) {
  const [s, e] = span;
  const from = full ? 0 : Math.max(0, s - CONTEXT);
  const to = full ? text.length : Math.min(text.length, e + CONTEXT);
  const markStyle = {
    ["--ev-tint"]: `color-mix(in srgb, var(${markVar}) 26%, transparent)`,
    ["--ev-line"]: `var(${markVar})`,
  } as CSSProperties;
  return (
    <p className="mono" style={{ fontSize: 13, lineHeight: 1.7, whiteSpace: "pre-wrap", margin: 0 }}>
      {from > 0 && "…"}
      {text.slice(from, s)}
      <mark data-testid={testId} className="ev-mark" style={markStyle}>
        {text.slice(s, e)}
      </mark>
      {text.slice(e, to)}
      {to < text.length && "…"}
    </p>
  );
}

export type EvidenceProps = {
  profileText: string | null;
  profileSpan: [number, number] | null;
  requirementText: string;
  requirementSpan: [number, number];
  rationale?: string;
  verdict?: Verdict;
};

/** The product promise: the exact resume line next to the exact job line. */
export function Evidence({
  profileText, profileSpan, requirementText, requirementSpan, rationale, verdict = "met",
}: EvidenceProps) {
  const [full, setFull] = useState(false);
  const hasResume = profileText !== null && profileSpan !== null;
  const meta = VERDICT[verdict] ?? VERDICT.met;
  const Icon = meta.Icon;

  return (
    <aside
      key={`${verdict}-${requirementSpan[0]}-${profileSpan?.[0] ?? "x"}`}
      className="panel panel-lg ev-card"
      aria-label="Evidence"
      style={{ display: "grid", gap: 16 }}
    >
      <div style={{ display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
        <span
          className="t-h3"
          aria-label={`Verdict: ${meta.label}`}
          style={{ display: "inline-flex", alignItems: "center", gap: 6, color: `var(${meta.v})` }}
        >
          <Icon size={18} strokeWidth={2.5} aria-hidden /> {meta.label}
        </span>
        {rationale && <span className="t-sm" style={{ color: "var(--fg-muted)" }}>{rationale}</span>}
        <button
          type="button"
          className="btn-secondary"
          style={{ marginLeft: "auto", padding: "7px 12px", fontSize: 12 }}
          aria-expanded={full}
          onClick={() => setFull((f) => !f)}
        >
          {full ? "Show less" : "Show full context"}
        </button>
      </div>

      <div style={{ display: "grid", gap: 16, gridTemplateColumns: "repeat(auto-fit, minmax(300px, 1fr))" }}>
        <section aria-label="Job requirement" style={{ display: "grid", gap: 8 }}>
          <p className="label">Job requirement</p>
          <div className="ev-box">
            <Highlighted text={requirementText} span={requirementSpan} testId="evidence-requirement" full={full} markVar={meta.v} />
          </div>
        </section>
        <section aria-label="Your resume" style={{ display: "grid", gap: 8 }}>
          <p className="label">Your resume</p>
          <div className="ev-box">
            {hasResume ? (
              <Highlighted text={profileText} span={profileSpan} testId="evidence-profile" full={full} markVar={meta.v} />
            ) : (
              <p data-testid="evidence-none" className="t-sm" style={{ color: "var(--fg-muted)", margin: 0 }}>
                Your resume doesn&apos;t mention this.
              </p>
            )}
          </div>
        </section>
      </div>
    </aside>
  );
}
