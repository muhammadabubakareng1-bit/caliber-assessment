"use client";

export type View = "constellation" | "matrix";
const OPTS: { id: View; label: string }[] = [
  { id: "constellation", label: "Constellation" },
  { id: "matrix", label: "Matrix" },
];

export function ViewToggle({ value, onChange }: { value: View; onChange: (v: View) => void }) {
  return (
    <div role="group" aria-label="View" className="seg">
      {OPTS.map((o) => (
        <button
          key={o.id} type="button" aria-pressed={value === o.id}
          onClick={() => onChange(o.id)}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}
