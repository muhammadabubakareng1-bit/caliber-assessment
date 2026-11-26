"use client";

import { Check, Minus, X, type LucideIcon } from "lucide-react";
import type { Verdict } from "@/lib/match/schema";

export type MatrixRow = { matchId: string; requirementId: string; label: string; verdict: Verdict; category?: "must" | "nice" };

const V: Record<Verdict, { label: string; Icon: LucideIcon; cls: string }> = {
  met: { label: "met", Icon: Check, cls: "verdict-met" },
  partial: { label: "partial", Icon: Minus, cls: "verdict-partial" },
  missing: { label: "missing", Icon: X, cls: "verdict-missing" },
};

/** Per-requirement rows; the verdict cell (label + shape) opens that match's evidence. */
export function Matrix({ rows, onPick, activeMatchId }: {
  rows: MatrixRow[]; onPick: (matchId: string) => void; activeMatchId?: string | null;
}) {
  return (
    <table className="panel" style={{ width: "100%", borderCollapse: "collapse" }} aria-label="Requirements matrix">
      <thead>
        <tr>
          <th scope="col" className="label" style={{ textAlign: "left", padding: "12px 16px" }}>Requirement</th>
          <th scope="col" className="label" style={{ textAlign: "left", padding: "12px 16px", width: 140 }}>Verdict</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((r) => {
          const v = V[r.verdict];
          return (
            <tr key={r.matchId} className="hairline-b">
              <td className="t-sm" style={{ padding: "12px 16px" }}>
                {r.label}
                {r.category === "nice" && <span className="t-caption" style={{ marginLeft: 8 }}>nice</span>}
              </td>
              <td style={{ padding: 0 }}>
                <button
                  type="button" className="overview-row" data-cell={r.matchId}
                  aria-label={`${r.label}: ${v.label}. Show evidence`}
                  aria-pressed={activeMatchId === r.matchId}
                  onClick={() => onPick(r.matchId)}
                  style={{ all: "unset", boxSizing: "border-box", cursor: "pointer", width: "100%", padding: "12px 16px", display: "inline-flex", alignItems: "center", gap: 8 }}
                >
                  <span className={`t-sm ${v.cls}`} style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
                    <v.Icon size={12} strokeWidth={1.5} aria-hidden />
                    <span style={{ color: "var(--fg)" }}>{v.label}</span>
                  </span>
                </button>
              </td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}
