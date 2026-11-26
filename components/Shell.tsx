import type { ReactNode } from "react";
import { Crosshair } from "lucide-react";

/** App frame: hairline top bar with the wordmark, then a bounded content area. */
export function Shell({ children }: { children: ReactNode }) {
  return (
    <div style={{ minHeight: "100vh", display: "flex", flexDirection: "column" }}>
      <header
        className="hairline-b"
        style={{
          height: 48,
          display: "flex",
          alignItems: "center",
          gap: 8,
          padding: "0 24px",
          background: "var(--canvas)",
        }}
      >
        <Crosshair size={16} strokeWidth={1.5} color="var(--accent)" aria-hidden />
        <span
          className="t-sm"
          style={{ fontWeight: 700, letterSpacing: "-0.01em" }}
        >
          Caliber
        </span>
      </header>
      <main
        style={{
          flex: 1,
          width: "100%",
          maxWidth: 1200,
          margin: "0 auto",
          padding: "48px 24px",
        }}
      >
        {children}
      </main>
    </div>
  );
}
