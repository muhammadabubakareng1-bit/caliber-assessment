import { createRequire } from "node:module";
import path from "node:path";
import { classifyUpload } from "./accept";

// pdfjs is loaded lazily (inside pdfText) so nothing from it is evaluated at
// module load, e.g. during Next's page-data collection.
const getFontDir = () =>
  path.join(
    path.dirname(createRequire(import.meta.url).resolve("pdfjs-dist/package.json")),
    "standard_fonts",
  ) + path.sep;

export type ParseResult = { text: string } | { error: "unreadable" };

// Fill colours with relative luminance above this are treated as
// white-on-white (page background assumed white) and dropped.
const NEAR_WHITE = 0.93;
const MIN_FONT_SIZE = 1; // sub-1pt text is invisible in practice
const MIN_ALPHA = 0.1; // fill opacity (ExtGState ca) below this is invisible
// KNOWN LIMITATION: background assumed white; white text on a dark background
// will be dropped (fail-closed). Background detection is out of scope.
const MARGIN = 2; // pt of tolerance outside the page box

type Mat = [number, number, number, number, number, number];
const mul = (a: Mat, b: Mat): Mat => [
  a[0] * b[0] + a[1] * b[2],
  a[0] * b[1] + a[1] * b[3],
  a[2] * b[0] + a[3] * b[2],
  a[2] * b[1] + a[3] * b[3],
  a[4] * b[0] + a[5] * b[2] + b[4],
  a[4] * b[1] + a[5] * b[3] + b[5],
];
const IDENT: Mat = [1, 0, 0, 1, 0, 0];

// pdfjs sometimes nests the 6 numbers in a typed array.
function toMat(a: ArrayLike<number> | [ArrayLike<number>]): Mat {
  const v = (typeof a[0] === "number" ? a : a[0]) as ArrayLike<number>;
  return [v[0], v[1], v[2], v[3], v[4], v[5]];
}

function lum(r: number, g: number, b: number) {
  return (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
}

function hex(h: string): [number, number, number] {
  const m = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(h);
  // unparseable colour: treat as hidden-unsafe? fail closed -> white
  return m ? [parseInt(m[1], 16), parseInt(m[2], 16), parseInt(m[3], 16)] : [255, 255, 255];
}

type Glyph = { unicode?: string; width?: number } | number | null;

interface State {
  ctm: Mat;
  fill: [number, number, number];
  alpha: number;
  fontSize: number;
  renderMode: number;
  charSpacing: number;
  wordSpacing: number;
  hScale: number;
  leading: number;
}

type Run = { str: string; x: number; y: number; endX: number; size: number };

async function pdfText(buf: Buffer): Promise<string> {
  const { getDocument, OPS } = await import("pdfjs-dist/legacy/build/pdf.mjs");
  const fontDir = getFontDir();
  const task = getDocument({
    data: new Uint8Array(buf),
    useWorkerFetch: false,
    isEvalSupported: false,
    useSystemFonts: false,
    standardFontDataUrl: fontDir,
    verbosity: 0,
  } as Parameters<typeof getDocument>[0]);
  const pdf = await task.promise;
  const pages: string[] = [];
  try {
    for (let p = 1; p <= pdf.numPages; p++) {
      const page = await pdf.getPage(p);
      const [vx0, vy0, vx1, vy1] = page.view;
      const ops = await page.getOperatorList();
      const runs: Run[] = [];

      let st: State = {
        ctm: IDENT, fill: [0, 0, 0], alpha: 1, fontSize: 0, renderMode: 0,
        charSpacing: 0, wordSpacing: 0, hScale: 1, leading: 0,
      };
      const stack: State[] = [];
      let tm: Mat = IDENT;
      let tlm: Mat = IDENT;

      const show = (glyphs: Glyph[]) => {
        let str = "";
        let adv = 0; // advance in text space units (pre-fontSize applied)
        for (const g of glyphs) {
          if (typeof g === "number") {
            adv -= (g / 1000) * st.fontSize * st.hScale;
          } else if (g) {
            const w = ((g.width ?? 0) / 1000) * st.fontSize + st.charSpacing +
              (g.unicode === " " ? st.wordSpacing : 0);
            adv += w * st.hScale;
            str += g.unicode ?? "";
          }
        }
        const full = mul(tm, st.ctm);
        const x = full[4];
        const y = full[5];
        const size = Math.abs(st.fontSize * Math.hypot(full[2], full[3]));
        const endFull = mul([1, 0, 0, 1, adv, 0], full);
        const hidden =
          st.renderMode === 3 || // invisible render mode
          size < MIN_FONT_SIZE ||
          st.alpha < MIN_ALPHA ||
          lum(...st.fill) > NEAR_WHITE ||
          x < vx0 - MARGIN || x > vx1 + MARGIN ||
          y < vy0 - MARGIN || y > vy1 + MARGIN;
        tm = mul([1, 0, 0, 1, adv, 0], tm);
        if (!hidden && str) runs.push({ str, x, y, endX: endFull[4], size });
      };

      const nextLine = () => {
        tlm = mul([1, 0, 0, 1, 0, -st.leading], tlm);
        tm = tlm;
      };

      for (let i = 0; i < ops.fnArray.length; i++) {
        const fn = ops.fnArray[i];
        const a = ops.argsArray[i] as any;
        switch (fn) {
          case OPS.save: stack.push({ ...st }); break;
          case OPS.restore: st = stack.pop() ?? st; break;
          case OPS.transform: st.ctm = mul(toMat(a), st.ctm); break;
          case OPS.beginText: tm = IDENT; tlm = IDENT; break;
          case OPS.setTextMatrix: tm = tlm = toMat(a); break;
          case OPS.moveText: tlm = mul([1, 0, 0, 1, a[0], a[1]], tlm); tm = tlm; break;
          case OPS.setLeadingMoveText:
            st.leading = -a[1];
            tlm = mul([1, 0, 0, 1, a[0], a[1]], tlm); tm = tlm; break;
          case OPS.setLeading: st.leading = a[0]; break;
          case OPS.nextLine: nextLine(); break;
          case OPS.setFont: st.fontSize = a[1]; break;
          case OPS.setCharSpacing: st.charSpacing = a[0]; break;
          case OPS.setWordSpacing: st.wordSpacing = a[0]; break;
          case OPS.setHScale: st.hScale = a[0] / 100; break;
          case OPS.setTextRenderingMode: st.renderMode = a[0]; break;
          case OPS.setFillRGBColor:
            st.fill = typeof a[0] === "string" ? hex(a[0]) : [a[0], a[1], a[2]]; break;
          case OPS.setFillGray: st.fill = [a[0], a[0], a[0]]; break;
          case OPS.setFillCMYKColor: {
            const [c, m, y, k] = a as number[];
            st.fill = [255 * (1 - c) * (1 - k), 255 * (1 - m) * (1 - k), 255 * (1 - y) * (1 - k)];
            break;
          }
          case OPS.setGState:
            for (const [k, v] of a[0] as [string, unknown][]) {
              if (k === "ca" && typeof v === "number") st.alpha = v;
            }
            break;
          case OPS.showText: show(a[0]); break;
          case OPS.showSpacedText: show(a[0]); break;
          case OPS.nextLineShowText: nextLine(); show(a[0]); break;
          case OPS.nextLineSetSpacingShowText:
            st.wordSpacing = a[0]; st.charSpacing = a[1]; nextLine(); show(a[2]); break;
        }
      }

      // Assemble runs into lines (PDF y grows upward).
      let out = "";
      let prev: Run | undefined;
      for (const r of runs) {
        if (prev) {
          if (Math.abs(r.y - prev.y) > Math.max(1, prev.size * 0.5)) out += "\n";
          else if (r.x - prev.endX > prev.size * 0.15 && !out.endsWith(" ") && !r.str.startsWith(" ")) out += " ";
        }
        out += r.str;
        prev = r;
      }
      pages.push(out);
    }
  } finally {
    await task.destroy();
  }
  return pages.join("\n\n");
}

export async function parseDocument(buf: Buffer, mime: string, name?: string): Promise<ParseResult> {
  const kind = classifyUpload({ name, mime });
  let text: string;
  if (kind === "pdf") {
    try {
      text = await pdfText(buf);
    } catch {
      return { error: "unreadable" };
    }
  } else if (kind === "text") {
    text = buf.toString("utf8");
  } else {
    return { error: "unreadable" };
  }
  return text.trim() ? { text } : { error: "unreadable" };
}
