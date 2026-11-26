import { afterEach, describe, expect, test, vi } from "vitest";
import { render, screen, cleanup, fireEvent } from "@testing-library/react";
import { Overview } from "@/components/Overview";
import type { JobSummary } from "@/lib/match/summary";

afterEach(cleanup);

const jobs: JobSummary[] = [
  { jobId: "a", title: "stretch-role.pdf", band: "stretch", metCount: 9, partialCount: 1, missingCount: 8 },
  { jobId: "b", title: "strong-low.pdf", band: "strong", metCount: 6, partialCount: 1, missingCount: 0 },
  { jobId: "c", title: "strong-high.pdf", band: "strong", metCount: 8, partialCount: 0, missingCount: 1 },
  { jobId: "d", title: "moderate.pdf", band: "moderate", metCount: 5, partialCount: 2, missingCount: 3 },
];

describe("Overview", () => {
  test("jobs render sorted by fit with band labels", () => {
    render(<Overview jobs={jobs} onSelect={() => {}} />);
    const items = screen.getAllByRole("listitem");
    expect(items.map((i) => i.querySelector("[data-title]")?.textContent)).toEqual([
      "strong-high.pdf", "strong-low.pdf", "moderate.pdf", "stretch-role.pdf",
    ]);
    expect(items[0].textContent).toMatch(/Strong/);
    expect(items[2].textContent).toMatch(/Moderate/);
    expect(items[3].textContent).toMatch(/Stretch/);
    expect(items[0].textContent).toMatch(/8\s*met/i);
    expect(items[0].textContent).toMatch(/1\s*missing/i);
    expect(items[0].querySelector("svg")).not.toBeNull();
  });

  test("ties on band and met count fall back to title order", () => {
    const tied: JobSummary[] = [
      { jobId: "z", title: "b-role.pdf", band: "strong", metCount: 5, partialCount: 0, missingCount: 0 },
      { jobId: "y", title: "a-role.pdf", band: "strong", metCount: 5, partialCount: 0, missingCount: 0 },
    ];
    render(<Overview jobs={tied} onSelect={() => {}} />);
    const titles = screen.getAllByRole("listitem").map((i) => i.querySelector("[data-title]")?.textContent);
    expect(titles).toEqual(["a-role.pdf", "b-role.pdf"]);
  });

  test("selecting a job fires onSelect", () => {
    const onSelect = vi.fn();
    render(<Overview jobs={jobs} onSelect={onSelect} />);
    fireEvent.click(screen.getByRole("button", { name: /moderate\.pdf/i }));
    expect(onSelect).toHaveBeenCalledWith("d");
  });
});
