// Single source of truth for which uploads are accepted. Used by BOTH the
// frontend (components/Upload.tsx) and the backend (parseDocument) so the two
// can never drift apart.

export const PDF_EXTENSIONS = [".pdf"] as const;
export const TEXT_EXTENSIONS = [".txt", ".md", ".markdown", ".text"] as const;
export const ACCEPTED_EXTENSIONS = [...PDF_EXTENSIONS, ...TEXT_EXTENSIONS] as const;
export const ACCEPTED_MIME_TYPES = [
  "application/pdf",
  "text/plain",
  "text/markdown",
  "text/x-markdown",
] as const;

export type UploadKind = "pdf" | "text";

const extOf = (name: string): string => {
  const i = name.lastIndexOf(".");
  return i < 0 ? "" : name.slice(i).toLowerCase();
};

const baseMime = (mime: string): string => mime.split(";")[0].trim().toLowerCase();

/**
 * Decide how to treat an upload. When a filename is given it must carry a known
 * extension (guards e.g. `x.exe` + `text/plain`). A specific MIME wins; an
 * empty/generic/unrecognised MIME falls back to the extension. Without a name
 * (legacy callers) only the MIME is used.
 */
export function classifyUpload({ name, mime }: { name?: string; mime?: string }): UploadKind | null {
  const m = baseMime(mime ?? "");
  const ext = name === undefined ? undefined : extOf(name);
  if (ext !== undefined && !(ACCEPTED_EXTENSIONS as readonly string[]).includes(ext)) return null;
  if (m === "application/pdf") return "pdf";
  if (m.startsWith("text/")) return "text";
  if (ext === undefined) return null;
  return (PDF_EXTENSIONS as readonly string[]).includes(ext) ? "pdf" : "text";
}

export function isAcceptableUpload(f: { name: string; mime?: string }): boolean {
  return classifyUpload(f) !== null;
}
