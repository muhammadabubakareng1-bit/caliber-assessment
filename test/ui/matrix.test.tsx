import { afterEach, describe, expect, test, vi } from "vitest";
import { render, screen, cleanup, fireEvent } from "@testing-library/react";
import { useState } from "react";
import { Matrix, type MatrixRow } from "@/components/Matrix";
import { Evidence } from "@/components/Evidence";
import { ViewToggle } from "@/components/ViewToggle";

afterEach(cleanup);

const resume = "Skills: Python, SQL. Built data pipelines at Acme.";
const job = "We need: 3+ years Python experience. Nice: Rust.";
const pS: [number, number] = [8, 14], rS: [number, number] = [9, 33];
const rows: MatrixRow[] = [
  { matchId: "m1", requirementId: "r1", label: "3+ years Python", verdict: "met" },
  { matchId: "m2", requirementId: "r2", label: "Rust", verdict: "missing" },
];

function Harness() {
  const [id, setId] = useState<string | null>(null);
  return (
    <>
      <Matrix rows={rows} onPick={setId} />
      {id === "m1" && <Evidence profileText={resume} profileSpan={pS} requirementText={job} requirementSpan={rS} />}
    </>
  );
}

describe("Matrix", () => {
  test("clicking a cell opens evidence with highlighted spans on both sides", () => {
    render(<Harness />);
    expect(screen.getAllByRole("button").map((b) => b.textContent)).toEqual(["met", "missing"]);
    fireEvent.click(screen.getByRole("button", { name: /3\+ years Python: met/ }));
    expect(screen.getByTestId("evidence-requirement").textContent).toBe(job.slice(...rS));
    expect(screen.getByTestId("evidence-profile").textContent).toBe(resume.slice(...pS));
  });

  test("onPick receives matchId", () => {
    const onPick = vi.fn();
    render(<Matrix rows={rows} onPick={onPick} />);
    fireEvent.click(screen.getByRole("button", { name: /Rust: missing/ }));
    expect(onPick).toHaveBeenCalledWith("m2");
  });

  test("ViewToggle switches", () => {
    const onChange = vi.fn();
    render(<ViewToggle value="constellation" onChange={onChange} />);
    fireEvent.click(screen.getByRole("button", { name: "Matrix" }));
    expect(onChange).toHaveBeenCalledWith("matrix");
  });
});
