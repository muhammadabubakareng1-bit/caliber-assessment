"use client";

import { useEffect, useState } from "react";
import { motion } from "motion/react";
import { Check, Circle, CircleDot } from "lucide-react";
import { tokens } from "@/lib/ui/tokens";

export type DissectionEvent = {
  stage: string;
  jobId?: string;
  progress?: number;
  error?: string;
  fatal?: boolean;
};

const STAGES: { key: string; label: string }[] = [
  { key: "parse", label: "Parse documents" },
  { key: "extract-profile", label: "Extract profile" },
  { key: "extract-requirements", label: "Extract requirements" },
  { key: "match", label: "Match evidence" },
  { key: "embed", label: "Index spans" },
  { key: "done", label: "Complete" },
];

const PROFILE_CHIPS = ["roles", "skills", "tenure", "education", "projects"];
const REQ_CHIPS = ["must-have", "nice-to-have", "years", "tools", "domain"];

/** null = not yet known (SSR / first paint): treated as reduced, then upgraded. */
function useReducedMotion(): boolean {
  const [reduced, setReduced] = useState<boolean | null>(null);
  useEffect(() => {
    const mq = typeof window.matchMedia === "function"
      ? window.matchMedia("(prefers-reduced-motion: reduce)")
      : null;
    setReduced(mq ? mq.matches : false);
    if (!mq?.addEventListener) return;
    const on = (e: MediaQueryListEvent) => setReduced(e.matches);
    mq.addEventListener("change", on);
    return () => mq.removeEventListener("change", on);
  }, []);
  return reduced !== false;
}

function derive(events: DissectionEvent[]) {
  let stage = "";
  let progress = 0;
  let error: string | undefined;
  for (const e of events) {
    if (e.error) error = e.error;
    if (e.stage !== "error") stage = e.stage;
    if (typeof e.progress === "number") progress = e.progress;
  }
  if (stage === "done") progress = 100;
  const idx = STAGES.findIndex((s) => s.key === stage || (stage === "resume-done" && s.key === "extract-requirements") || (stage === "job-done" && s.key === "match"));
  return { stage, progress, error, idx: idx < 0 ? 0 : idx };
}

function stageLabel(stage: string) {
  return STAGES.find((s) => s.key === stage)?.label ?? stage;
}

function Plain({ events }: { events: DissectionEvent[] }) {
  const { progress, error, idx } = derive(events);
  return (
    <section className="panel panel-lg">
      <p className="label">Ingest</p>
      <ol aria-label="Ingest progress" className="t-sm" style={{ listStyle: "none", padding: 0, margin: "12px 0 0", display: "grid", gap: 8 }}>
        {STAGES.map((s, i) => (
          <li key={s.key} aria-current={i === idx ? "step" : undefined} style={{ color: i <= idx ? tokens.fg : tokens.fgMuted, fontWeight: i === idx ? 600 : 400 }}>
            {s.label}{i === idx && <span> {progress}%</span>}
          </li>
        ))}
      </ol>
      {error && <p role="alert" className="t-sm" style={{ color: tokens.verdict.missing, marginTop: 12 }}>{error}</p>}
    </section>
  );
}

function Doc({ title, chips, active, offset }: { title: string; chips: string[]; active: boolean; offset: number }) {
  return (
    <div className="panel" style={{ position: "relative", flex: 1, minWidth: 0, overflow: "hidden", minHeight: 200 }}>
      <p className="label">{title}</p>
      {/* skeleton text lines: the "document" before decomposition */}
      <div aria-hidden style={{ marginTop: 12, display: "grid", gap: 8 }}>
        {[88, 72, 94, 60, 80, 66].map((w, i) => (
          <motion.div
            key={i}
            animate={{ opacity: active ? [0.25, 0.6, 0.25] : 0.25 }}
            transition={{ duration: 2.4, repeat: active ? Infinity : 0, delay: i * 0.12 }}
            style={{ height: 4, width: `${w}%`, background: tokens.border }}
          />
        ))}
      </div>
      {/* extracted fields stagger in as the scan passes */}
      <div style={{ marginTop: 16, display: "flex", flexWrap: "wrap", gap: 8 }}>
        {chips.map((c, i) => (
          <motion.span
            key={c}
            className="chip"
            initial={{ opacity: 0, y: 6 }}
            animate={active ? { opacity: 1, y: 0 } : { opacity: 0, y: 6 }}
            transition={{ duration: 0.3, delay: offset + i * 0.12 }}
            style={{ borderColor: `${tokens.accent}55` }}
          >
            {c}
          </motion.span>
        ))}
      </div>
      {active && (
        <motion.div
          data-scanline
          aria-hidden
          initial={{ top: "0%" }}
          animate={{ top: ["0%", "100%", "0%"] }}
          transition={{ duration: 3.2, repeat: Infinity, ease: "easeInOut" }}
          style={{
            position: "absolute", left: 0, right: 0, height: 1,
            background: tokens.accent, boxShadow: `0 0 12px 1px ${tokens.accent}`,
          }}
        />
      )}
    </div>
  );
}

/** The ingest reveal: scan sweep, documents decomposing into profile / requirements. */
export function Dissection({ events }: { events: DissectionEvent[] }) {
  const reduced = useReducedMotion();
  if (reduced) return <Plain events={events} />;

  const { stage, progress, error, idx } = derive(events);
  const finished = stage === "done";
  return (
    <section style={{ display: "grid", gap: 16 }}>
      <div style={{ display: "flex", gap: 16, flexWrap: "wrap" }}>
        <Doc title="Resume → profile" chips={PROFILE_CHIPS} active={!finished && !error && idx <= 5} offset={0.1} />
        <Doc title="Jobs → requirements" chips={REQ_CHIPS} active={!finished && !error && idx >= 1} offset={0.4} />
      </div>
      <div className="panel">
        <div className="t-sm" style={{ display: "flex", justifyContent: "space-between" }}>
          <span aria-live="polite">{stageLabel(stage || "parse")}</span>
          <span className="mono">{progress}%</span>
        </div>
        <div style={{ height: 2, background: tokens.border, marginTop: 12 }}>
          <motion.div animate={{ width: `${progress}%` }} transition={{ duration: 0.4 }} style={{ height: 2, background: tokens.accent }} />
        </div>
        <ol aria-label="Ingest progress" className="t-caption" style={{ display: "flex", gap: 16, flexWrap: "wrap", listStyle: "none", padding: 0, margin: "12px 0 0" }}>
          {STAGES.slice(0, 5).map((s, i) => (
            <li key={s.key} style={{ color: i <= idx ? tokens.fg : tokens.fgMuted }}>
              <span style={{ display: "inline-flex", gap: 4, alignItems: "center" }}>
                {i < idx || finished ? <Check size={12} strokeWidth={1.5} aria-hidden /> : i === idx ? <CircleDot size={12} strokeWidth={1.5} color={tokens.accent} aria-hidden /> : <Circle size={12} strokeWidth={1.5} aria-hidden />}
                {s.label}
              </span>
            </li>
          ))}
        </ol>
        {error && <p role="alert" className="t-sm" style={{ color: tokens.verdict.missing, marginTop: 12 }}>{error}</p>}
      </div>
    </section>
  );
}
