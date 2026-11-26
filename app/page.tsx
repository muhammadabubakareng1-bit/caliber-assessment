"use client";

import { useRouter } from "next/navigation";
import { Upload } from "@/components/Upload";

export default function Home() {
  const router = useRouter();
  return (
    <section style={{ display: "grid", gap: 24 }}>
      <div>
        <p className="label">Career intelligence</p>
        <h1 className="t-display" style={{ marginTop: 8 }}>Caliber</h1>
      </div>
      <Upload onIngested={() => router.push("/results")} />
    </section>
  );
}
