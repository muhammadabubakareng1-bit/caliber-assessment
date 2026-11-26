"use client";

import { useEffect, useId, useState } from "react";
import { motion } from "motion/react";
import { layoutNodes } from "@/lib/ui/layout-nodes";

export type ConstellationItem = { requirementId: string; label: string; verdict: "met" | "partial" | "missing" };

/** Verdict = color + edge stroke pattern + node shape (two non-color channels; the visible word was removed, full verdict stays in aria-label/title). */
const STYLE = {
  met: { color: "var(--met)", width: 2.5, dash: undefined, word: "met" },
  partial: { color: "var(--partial)", width: 1.5, dash: "9 5", word: "partial" },
  missing: { color: "var(--missing)", width: 1, dash: "2 6", word: "missing" },
} as const;

const NODE_R = 9;
const LABEL_MAX = 20;
const LABEL_PX = 14; // matches .t-sm

function useReducedMotion(): boolean {
  const [reduced, setReduced] = useState<boolean | null>(null);
  useEffect(() => {
    const mq = typeof window.matchMedia === "function"
      ? window.matchMedia("(prefers-reduced-motion: reduce)") : null;
    setReduced(mq ? mq.matches : false);
    if (!mq?.addEventListener) return;
    const on = (e: MediaQueryListEvent) => setReduced(e.matches);
    mq.addEventListener("change", on);
    return () => mq.removeEventListener("change", on);
  }, []);
  return reduced !== false;
}

function NodeShape({ verdict }: { verdict: ConstellationItem["verdict"] }) {
  const c = STYLE[verdict].color;
  if (verdict === "met") return <circle r={NODE_R} fill={c} stroke={c} strokeWidth={1.5} />;
  if (verdict === "partial")
    return (
      <>
        <circle r={NODE_R} fill="var(--canvas)" stroke={c} strokeWidth={1.5} />
        <path d={`M0 ${-NODE_R} A${NODE_R} ${NODE_R} 0 0 1 0 ${NODE_R} Z`} fill={c} />
      </>
    );
  return <circle r={NODE_R} fill="var(--canvas)" stroke={c} strokeWidth={1} strokeDasharray="2 3" />;
}

const trunc = (s: string) => (s.length > LABEL_MAX ? s.slice(0, LABEL_MAX - 1) + "…" : s);

export function Constellation({
  items,
  onPick,
}: {
  items: ConstellationItem[];
  onPick: (requirementId: string) => void;
}) {
  const reduced = useReducedMotion();
  const uid = useId().replace(/[^a-zA-Z0-9]/g, "");
  const nodes = layoutNodes(items.map((i) => ({ id: i.requirementId })));
  const R = nodes[0]?.radius ?? 150;
  const padX = 190, padY = 56;
  const vbW = (R + padX) * 2, vbH = (R + padY) * 2;
  const sig = items.map((i) => `${i.requirementId}:${i.verdict}`).join("|");

  return (
    <svg
      role="group"
      aria-label="Fit constellation: you at the centre, each requirement as a node"
      viewBox={`${-vbW / 2} ${-vbH / 2} ${vbW} ${vbH}`}
      style={{ width: "100%", height: "auto", maxHeight: "70vh", display: "block" }}
      {...(reduced ? { "data-static": "" } : { "data-animated": "" })}
    >
      {/* instrument rings */}
      <circle r={R} fill="none" stroke="var(--border)" strokeWidth={0.5} />
      <circle r={R * 0.5} fill="none" stroke="var(--border)" strokeWidth={0.5} strokeDasharray="1 4" />

      <g key={reduced ? "static" : sig}>
        {items.map((it, i) => {
          const n = nodes[i];
          const s = STYLE[it.verdict];
          const d = `M0 0 L${n.x.toFixed(2)} ${n.y.toFixed(2)}`;
          const mid = `${uid}m${i}`;
          const delay = 0.15 + i * 0.07;
          return (
            <g key={it.requirementId}>
              {!reduced && (
                <mask id={mid} maskUnits="userSpaceOnUse" x={-vbW / 2} y={-vbH / 2} width={vbW} height={vbH}>
                  <motion.path
                    d={d} stroke="#fff" strokeWidth={6} fill="none"
                    initial={{ pathLength: 0 }} animate={{ pathLength: 1 }}
                    transition={{ duration: 0.7, delay, ease: "easeOut" }}
                  />
                </mask>
              )}
              <path
                data-edge={it.verdict}
                d={d} fill="none" stroke={s.color} strokeWidth={s.width}
                strokeDasharray={s.dash} strokeLinecap="round"
                mask={reduced ? undefined : `url(#${mid})`}
              />
            </g>
          );
        })}

        {items.map((it, i) => {
          const n = nodes[i];
          const s = STYLE[it.verdict];
          const mid = Math.abs(n.x) < 12; // near 12/6 o'clock: centre label above/below
          const right = n.x >= 0;
          const anchor = mid ? "middle" : right ? "start" : "end";
          const lx = mid ? 0 : right ? NODE_R + 8 : -(NODE_R + 8);
          const ly = mid ? (n.y < 0 ? -(NODE_R + 8) : NODE_R + 16) : 4;
          const pick = () => onPick(it.requirementId);
          const inner = (
            <g
              role="button" tabIndex={0} data-node={it.requirementId}
              aria-label={`${it.label}, ${s.word}`} /* full text; visible label is truncated */
              onClick={pick}
              onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); pick(); } }}
              style={{ cursor: "pointer", outline: "none" }}
              className="constellation-node"
            >
              <circle r={NODE_R + 10} fill="transparent" />
              <NodeShape verdict={it.verdict} />
              <text
                x={lx} y={ly} textAnchor={anchor}
                fill="var(--fg)" fontSize={LABEL_PX} fontWeight={500} style={{ fontFamily: "var(--font-sans)" }}
              >
                {trunc(it.label)}
              </text>
              <title>{`${it.label}: ${s.word}`}</title>
            </g>
          );
          return reduced ? (
            <g key={it.requirementId} transform={`translate(${n.x} ${n.y})`}>{inner}</g>
          ) : (
            <g key={it.requirementId} transform={`translate(${n.x} ${n.y})`}>
              <motion.g
                initial={{ opacity: 0 }} animate={{ opacity: 1 }}
                transition={{ duration: 0.35, delay: 0.5 + i * 0.07 }}
              >
                {inner}
              </motion.g>
            </g>
          );
        })}
      </g>

      {/* centre: you */}
      <g data-center="">
        <circle r={30} fill="var(--accent)" stroke="var(--accent)" strokeWidth={1.5} />
        <circle r={36} fill="none" stroke="var(--accent)" strokeWidth={0.5} opacity={0.5} />
        <text textAnchor="middle" y={4} fill="#ffffff" fontSize={12} fontWeight={700}
          style={{ fontFamily: "var(--font-sans)", letterSpacing: "0.08em" }}>YOU</text>
      </g>
    </svg>
  );
}
