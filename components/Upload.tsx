"use client";

import { useRef, useState } from "react";
import { FileText, Upload as UploadIcon } from "lucide-react";
import { Dissection, type DissectionEvent } from "./Dissection";
import { tokens } from "@/lib/ui/tokens";

const OK_EXT = /\.(pdf|txt|md|text)$/i;
const OK_MIME = new Set(["application/pdf", "text/plain", "text/markdown", "text/x-markdown"]);
const GENERIC_MIME = new Set(["", "application/octet-stream"]);

/** Extension must always be acceptable; a present, specific MIME must be too. */
export function isAcceptable(f: File): boolean {
  if (!OK_EXT.test(f.name)) return false;
  return GENERIC_MIME.has(f.type) || OK_MIME.has(f.type);
}

/** Parse an SSE byte stream into JSON events (handles chunk-split frames, CRLF, trailing frame). */
export async function* readSse(body: ReadableStream<Uint8Array>): AsyncGenerator<DissectionEvent> {
  const reader = body.getReader();
  const dec = new TextDecoder();
  let buf = "";
  const parse = (frame: string): DissectionEvent | null => {
    const data = frame.split("\n").filter((l) => l.startsWith("data:")).map((l) => l.slice(5).trimStart()).join("\n");
    if (!data) return null;
    try { return JSON.parse(data) as DissectionEvent; } catch { return null; }
  };
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      buf += dec.decode(value, { stream: true });
      buf = buf.replace(/\r\n/g, "\n");
      let i: number;
      while ((i = buf.indexOf("\n\n")) >= 0) {
        const frame = buf.slice(0, i);
        buf = buf.slice(i + 2);
        const ev = parse(frame);
        if (ev) yield ev;
      }
    }
    buf = (buf + dec.decode()).replace(/\r\n/g, "\n");
    const tail = parse(buf);
    if (tail) yield tail;
  } finally {
    try { await reader.cancel(); } catch { /* already closed */ }
    try { reader.releaseLock(); } catch { /* ignore */ }
  }
}

export function Upload({ onIngested }: { onIngested: () => void }) {
  const [resume, setResume] = useState<File | null>(null);
  const [jobs, setJobs] = useState<File[]>([]);
  const [message, setMessage] = useState<string | null>(null);
  const [events, setEvents] = useState<DissectionEvent[] | null>(null);
  const busy = useRef(false);

  function pick(files: FileList | null, multiple: boolean) {
    const list = Array.from(files ?? []);
    const bad = list.filter((f) => !isAcceptable(f));
    const good = list.filter(isAcceptable);
    if (!multiple && list.length > 1) {
      setMessage("Select exactly one resume file.");
      return;
    }
    setMessage(bad.length ? `${bad.map((f) => f.name).join(", ")}: only PDF or plain text files are accepted.` : null);
    if (!good.length) return;
    if (multiple) setJobs(good); else setResume(good[0]);
  }

  async function submit() {
    if (!resume || !jobs.length || busy.current) return;
    busy.current = true;
    const acc: DissectionEvent[] = [{ stage: "parse", progress: 0 }];
    setEvents(acc);
    const push = (e: DissectionEvent) => { acc.push(e); setEvents([...acc]); };
    try {
      const fd = new FormData();
      fd.append("resume", resume);
      jobs.forEach((j) => fd.append("jobs", j));
      const res = await fetch("/api/ingest", { method: "POST", body: fd });
      if (!res.ok || !res.body) {
        const j = await res.json().catch(() => ({}));
        push({ stage: "error", error: (j as { error?: string }).error ?? "Upload failed.", fatal: true });
        return;
      }
      let ok = false;
      let fatal = false;
      for await (const e of readSse(res.body)) {
        push(e);
        if (e.fatal) { fatal = true; break; }
        if (e.stage === "done") ok = true;
      }
      if (ok && !fatal) onIngested();
      else if (!fatal && !acc.some((e) => e.error)) push({ stage: "error", error: "Ingest ended unexpectedly.", fatal: true });
    } catch {
      push({ stage: "error", error: "Network error during ingest.", fatal: true });
    } finally {
      busy.current = false;
    }
  }

  if (events) {
    const failed = events.some((e) => e.error);
    return (
      <div style={{ display: "grid", gap: 16 }}>
        <Dissection events={events} />
        {failed && (
          <button type="button" onClick={() => { setEvents(null); setMessage(null); }} className="btn-secondary"
            style={{ justifySelf: "start" }}>
            Try again
          </button>
        )}
      </div>
    );
  }

  const field = (label: string, multiple: boolean, files: File[]) => (
    <div className="panel" style={{ flex: 1, minWidth: 260 }}>
      <label className="label" htmlFor={multiple ? "jobs-input" : "resume-input"}>{label}</label>
      <input
        id={multiple ? "jobs-input" : "resume-input"}
        type="file"
        multiple={multiple}
        accept=".pdf,.txt,.md,application/pdf,text/plain"
        onChange={(e) => pick(e.target.files, multiple)}
        className="input"
        style={{ display: "block", marginTop: 12 }}
      />
      <ul style={{ listStyle: "none", padding: 0, margin: "12px 0 0", display: "grid", gap: 8 }}>
        {files.map((f, i) => (
          <li key={`${f.name}-${i}`} className="mono t-sm" style={{ display: "flex", gap: 8, alignItems: "center" }}>
            <FileText size={14} strokeWidth={1.5} color={tokens.accent} aria-hidden />
            <span>{f.name}</span>
          </li>
        ))}
      </ul>
    </div>
  );

  return (
    <section style={{ display: "grid", gap: 16 }}>
      <div style={{ display: "flex", gap: 16, flexWrap: "wrap" }}>
        {field("Resume file", false, resume ? [resume] : [])}
        {field("Job files", true, jobs)}
      </div>
      {message && <p role="alert" className="t-sm" style={{ color: tokens.verdict.missing }}>{message}</p>}
      <button
        type="button"
        onClick={submit}
        disabled={!resume || !jobs.length}
        className="btn-primary"
        style={{ justifySelf: "start" }}
      >
        <UploadIcon size={14} strokeWidth={1.5} aria-hidden /> Analyse
      </button>
    </section>
  );
}
