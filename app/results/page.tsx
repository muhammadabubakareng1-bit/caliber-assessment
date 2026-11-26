"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Overview } from "@/components/Overview";
import type { JobSummary } from "@/lib/match/summary";

export default function ResultsPage() {
  const router = useRouter();
  const [jobs, setJobs] = useState<JobSummary[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let live = true;
    fetch("/api/results")
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(`HTTP ${r.status}`))))
      .then((d: { jobs: JobSummary[] }) => { if (live) setJobs(d.jobs); })
      .catch((e: unknown) => { if (live) setError(e instanceof Error ? e.message : String(e)); });
    return () => { live = false; };
  }, []);

  return (
    <section style={{ display: "grid", gap: 24 }}>
      <div>
        <p className="label">Overview</p>
        <h1 className="t-display" style={{ marginTop: 8 }}>Which should I go for?</h1>
      </div>
      {error ? (
        <p role="alert" className="t-sm">Could not load results: {error}</p>
      ) : jobs === null ? (
        <p role="status" className="t-sm">Loading</p>
      ) : jobs.length === 0 ? (
        <p className="t-sm">No analysed jobs yet. Upload a resume and jobs first.</p>
      ) : (
        <Overview jobs={jobs} onSelect={(id) => router.push(`/results/${encodeURIComponent(id)}`)} />
      )}
    </section>
  );
}
