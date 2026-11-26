"use client";

import { useRef, useState } from "react";
import { Send } from "lucide-react";
import { readSse } from "./Upload";

export type ChatCitation = { documentId: string; span: [number, number]; text: string };

export function Chat({ jobId, onAnswered }: { jobId?: string; onAnswered?: () => void }) {
  const [question, setQuestion] = useState("");
  const [answer, setAnswer] = useState("");
  const [citations, setCitations] = useState<ChatCitation[]>([]);
  const [open, setOpen] = useState<ChatCitation | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const lock = useRef(false);

  async function ask(e: React.FormEvent) {
    e.preventDefault();
    const q = question.trim();
    if (!q || lock.current) return;
    lock.current = true;
    setBusy(true); setAnswer(""); setCitations([]); setOpen(null); setError(null);
    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(jobId ? { question: q, jobId } : { question: q }),
      });
      if (!res.ok || !res.body) {
        const j = (await res.json().catch(() => null)) as { error?: string } | null;
        throw new Error(j?.error ?? `HTTP ${res.status}`);
      }
      for await (const raw of readSse(res.body)) {
        const ev = raw as unknown as { type?: string; delta?: string; citations?: ChatCitation[]; error?: string };
        if (ev.type === "text" && ev.delta) setAnswer((a) => a + ev.delta);
        else if (ev.type === "citations") setCitations(ev.citations ?? []);
        else if (ev.type === "error") setError(ev.error ?? "Answer generation failed.");
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      lock.current = false;
      setBusy(false);
      onAnswered?.();
    }
  }

  return (
    <section className="panel" aria-label="Chat" style={{ display: "grid", gap: 12 }}>
      <p className="label">Ask about your fit</p>
      <form onSubmit={ask} style={{ display: "flex", gap: 8 }}>
        <input
          aria-label="Question"
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
          placeholder="Do I meet the Python requirement?"
          className="input"
          style={{ flex: 1 }}
        />
        <button type="submit" disabled={busy || !question.trim()} aria-label="Ask" className="btn-primary">
          <Send size={14} aria-hidden /> Ask
        </button>
      </form>
      {error && <p role="alert" className="t-sm" style={{ color: "var(--missing)" }}>{error}</p>}
      {answer && <p data-testid="chat-answer" aria-live="polite" className="t-body" style={{ whiteSpace: "pre-wrap" }}>{answer}</p>}
      {citations.length > 0 && (
        <ul aria-label="Citations" style={{ display: "flex", flexWrap: "wrap", gap: 8, listStyle: "none", margin: 0, padding: 0 }}>
          {citations.map((c, i) => (
            <li key={`${c.documentId}-${c.span[0]}-${c.span[1]}-${i}`}>
            <button
              type="button"
              data-testid="citation-chip"
              aria-pressed={open === c}
              onClick={() => setOpen(open === c ? null : c)}
              className="chip"
              style={{ maxWidth: 260, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}
            >
              [{i + 1}] {c.text}
            </button>
            </li>
          ))}
        </ul>
      )}
      {open && (
        <aside aria-label="Cited evidence" className="panel" style={{ display: "grid", gap: 8 }}>
          <p className="label">Cited text</p>
          <p className="mono" style={{ fontSize: 13, lineHeight: 1.6, whiteSpace: "pre-wrap" }}>
            <mark data-testid="citation-evidence" style={{ background: "color-mix(in srgb, var(--accent) 28%, transparent)", color: "var(--fg)", outline: "1px solid var(--accent)" }}>
              {open.text}
            </mark>
          </p>
        </aside>
      )}
    </section>
  );
}
