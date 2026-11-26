"use client";

import { use, useEffect, useState } from "react";
import { Constellation } from "@/components/Constellation";
import { Matrix } from "@/components/Matrix";
import { ViewToggle, type View } from "@/components/ViewToggle";
import { Chat } from "@/components/Chat";
import { InterviewPrep } from "@/components/InterviewPrep";
import { Evidence } from "@/components/Evidence";
import type { EvidenceData, JobDetail } from "@/lib/job-detail";

export default function JobPage({ params }: { params: Promise<{ jobId: string }> }) {
  const { jobId } = use(params);
  const [detail, setDetail] = useState<JobDetail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [view, setView] = useState<View>("constellation");
  const [matchId, setMatchId] = useState<string | null>(null);
  const [evidence, setEvidence] = useState<EvidenceData | null>(null);
  const [evError, setEvError] = useState(false);

  useEffect(() => {
    let live = true;
    fetch(`/api/job/${encodeURIComponent(jobId)}`)
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(r.status === 404 ? "Job not found" : `HTTP ${r.status}`))))
      .then((d: JobDetail) => { if (live) setDetail(d); })
      .catch((e: unknown) => { if (live) setError(e instanceof Error ? e.message : String(e)); });
    return () => { live = false; };
  }, [jobId]);

  useEffect(() => {
    if (!matchId) return;
    let live = true;
    setEvidence(null); setEvError(false);
    fetch(`/api/evidence/${encodeURIComponent(matchId)}`)
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error())))
      .then((d: EvidenceData) => { if (live) setEvidence(d); })
      .catch(() => { if (live) setEvError(true); });
    return () => { live = false; };
  }, [matchId]);

  const byReq = new Map((detail?.rows ?? []).map((r) => [r.requirementId, r.matchId]));

  return (
    <section style={{ display: "grid", gap: 24 }}>
      <div>
        <a href="/results" className="label" style={{ color: "var(--accent)" }}>&larr; Overview</a>
        <h1 className="t-display" style={{ marginTop: 8 }}>{detail?.title ?? "Job"}</h1>
      </div>
      {error ? (
        <p role="alert" className="t-sm">Could not load job: {error}</p>
      ) : !detail ? (
        <p role="status" className="t-sm">Loading</p>
      ) : (
        <>
          <ViewToggle value={view} onChange={setView} />
          {view === "constellation" ? (
            <Constellation
              items={detail.rows.map((r) => ({ requirementId: r.requirementId, label: r.label, verdict: r.verdict }))}
              onPick={(rid) => setMatchId(byReq.get(rid) ?? null)}
            />
          ) : (
            <Matrix rows={detail.rows} onPick={setMatchId} activeMatchId={matchId} />
          )}
          {matchId && (evError
            ? <p role="alert" className="t-sm">Could not load evidence.</p>
            : evidence ? <Evidence {...evidence} /> : <p role="status" className="t-sm">Loading evidence</p>)}
          <Chat jobId={jobId} />
          <InterviewPrep jobId={jobId} />
        </>
      )}
    </section>
  );
}
