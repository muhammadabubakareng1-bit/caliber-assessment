"use client";

import { useState } from "react";
import { GraduationCap } from "lucide-react";

type Q = { question: string; targetsRequirementId: string; why: string };

export function InterviewPrep({ jobId }: { jobId: string }) {
  const [qs, setQs] = useState<Q[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function generate() {
    if (busy) return;
    setBusy(true); setError(null);
    try {
      const res = await fetch("/api/interview", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ jobId }),
      });
      const j = (await res.json().catch(() => null)) as { questions?: Q[]; error?: string } | null;
      if (!res.ok) throw new Error(j?.error ?? `HTTP ${res.status}`);
      setQs(j?.questions ?? []);
    } catch (e) {
      setQs(null);
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="panel" aria-label="Interview prep" style={{ display: "grid", gap: 12 }}>
      <h2 className="t-h3">Interview prep</h2>
      <p className="t-sm" style={{ color: "var(--fg-muted)" }}>Likely questions aimed at the requirements you are weakest on.</p>
      <div>
        <button type="button" onClick={generate} disabled={busy} aria-busy={busy} className="btn-secondary">
          <GraduationCap size={16} aria-hidden /> {busy ? "Generating" : qs ? "Regenerate" : "Generate questions"}
        </button>
      </div>
      <div aria-live="polite">
        {busy && <p className="t-sm">Generating questions</p>}
        {!busy && qs && qs.length === 0 && <p role="status" className="t-sm">No gaps to prep for.</p>}
      </div>
      {error && <p role="alert" className="t-sm" style={{ color: "var(--missing)" }}>{error}</p>}
      {qs && qs.length > 0 && (
        <ol data-testid="interview-questions" style={{ display: "grid", gap: 12, paddingLeft: 24, margin: 0 }}>
          {qs.map((q, i) => (
            <li key={i}>
              <p className="t-body">{q.question}</p>
              <p className="t-caption" style={{ marginTop: 4 }}>{q.why}</p>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
