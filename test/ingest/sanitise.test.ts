import { describe, expect, test } from "vitest";
import { sanitise } from "@/lib/ingest/sanitise";

describe("sanitise", () => {
  test("sanitise removes zero-width chars and reports them", () => {
    const { clean, removed } = sanitise("Hel​lo‌ wor‍ld﻿");
    expect(clean).toBe("Hello world");
    expect(removed).toEqual(
      expect.arrayContaining(["U+200B", "U+200C", "U+200D", "U+FEFF"]),
    );
  });
  test("strips Unicode tag characters (ASCII smuggling) and reports them", () => {
    const tagged = "ok" + String.fromCodePoint(0xe0049, 0xe0067, 0xe006e) + "!";
    const { clean, removed } = sanitise(tagged);
    expect(clean).toBe("ok!");
    expect(removed).toEqual(expect.arrayContaining(["U+E0049", "U+E0067", "U+E006E"]));
  });
  test("normalises whitespace", () => {
    expect(sanitise("a \t  b\r\n\r\n\r\n\r\nc  ").clean).toBe("a b\n\nc");
  });
  test("clean text reports nothing removed", () => {
    expect(sanitise("plain").removed).toEqual([]);
  });
});
