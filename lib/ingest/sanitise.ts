// Strips invisible / zero-width characters and normalises whitespace.
// `clean` is the coordinate space later tasks map spans into.

const INVISIBLE =
  /[­͏؜ᅟᅠ឴឵᠎​-‏‪-‮⁠-⁯ㅤ︀-️﻿ﾠ\u{E0000}-\u{E007F}\u{E0100}-\u{E01EF}]/gu;

export function sanitise(text: string): { clean: string; removed: string[] } {
  const removed: string[] = [];
  const stripped = text.normalize("NFC").replace(INVISIBLE, (ch) => {
    const code = "U+" + ch.codePointAt(0)!.toString(16).toUpperCase().padStart(4, "0");
    if (!removed.includes(code)) removed.push(code);
    return "";
  });
  const clean = stripped
    .replace(/\r\n?/g, "\n")
    .replace(/[^\S\n]+/g, " ") // runs of non-newline whitespace -> single space
    .replace(/ ?\n ?/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
  return { clean, removed };
}
