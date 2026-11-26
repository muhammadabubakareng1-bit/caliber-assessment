import { afterEach, describe, expect, test, vi } from "vitest";
import { render, screen, cleanup, fireEvent } from "@testing-library/react";
import { Constellation } from "@/components/Constellation";

afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

function mockMatchMedia(reduce: boolean) {
  vi.stubGlobal("matchMedia", (q: string) => ({
    matches: reduce && q.includes("reduce"),
    media: q, addEventListener: () => {}, removeEventListener: () => {},
    addListener: () => {}, removeListener: () => {}, onchange: null, dispatchEvent: () => false,
  }));
}
const items = [
  { requirementId: "r1", label: "TypeScript", verdict: "met" as const },
  { requirementId: "r2", label: "Kubernetes", verdict: "partial" as const },
  { requirementId: "r3", label: "Rust", verdict: "missing" as const },
];

describe("Constellation", () => {
  test("constellation renders a node per requirement and is static under reduced motion", () => {
    mockMatchMedia(true);
    const onPick = vi.fn();
    render(<Constellation items={items} onPick={onPick} />);
    expect(document.querySelectorAll("[data-node]").length).toBe(3);
    expect(document.querySelectorAll("[data-edge]").length).toBe(3);
    expect(document.querySelector("[data-center]")).not.toBeNull();
    expect(document.querySelector("[data-static]")).not.toBeNull();
    expect(document.querySelector("[data-animated]")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: /Kubernetes.*partial/i }));
    expect(onPick).toHaveBeenCalledWith("r2");
  });
  test("animated when motion allowed; verdict encoded by shape+stroke", () => {
    mockMatchMedia(false);
    render(<Constellation items={items} onPick={() => {}} />);
    expect(document.querySelector("[data-animated]")).not.toBeNull();
    const e = (v: string) => document.querySelector(`[data-edge="${v}"]`)!.getAttribute("stroke-dasharray");
    expect(e("met")).toBeNull();
    expect(e("partial")).not.toBe(e("missing"));
  });
  test("keyboard Enter and Space pick; no mask in reduced motion; truncated label keeps full aria", () => {
    mockMatchMedia(true);
    const onPick = vi.fn();
    const long = "A very long requirement label that exceeds the cap";
    render(<Constellation items={[{ requirementId: "x", label: long, verdict: "met" }, items[1]]} onPick={onPick} />);
    expect(document.querySelector("mask")).toBeNull();
    const node = screen.getByRole("button", { name: new RegExp(long) });
    expect(node.textContent).toContain("…");
    fireEvent.keyDown(node, { key: "Enter" });
    fireEvent.keyDown(node, { key: " " });
    expect(onPick).toHaveBeenCalledTimes(2);
    expect(onPick).toHaveBeenCalledWith("x");
  });
});
