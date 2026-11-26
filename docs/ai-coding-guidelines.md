# Caliber: AI coding assistant guidelines

Caliber turns an uploaded resume plus a job description into structured, evidence-backed match results and a grounded chat. These rules are what the codebase was built under. Any AI coding assistant working in this repo must follow them.

## Architecture invariants

- Pipeline: upload -> `lib/ingest` (parse + sanitise) -> `lib/extract` (structured extraction) -> `lib/match` (reasoned matching, summary, bands) -> `lib/retrieval` (pgvector) -> `lib/chat` (grounded answers). API routes in `app/api/*` stay thin and delegate to `lib/*`.
- Structured extraction comes first. Retrieval and chat run over extracted items, not raw resume chunks.
- Every LLM call goes through `lib/llm/client.ts`. No direct provider SDK calls elsewhere.
- Every LLM output is a structured object validated with zod (schemas in `lib/extract/schemas.ts`, `lib/match/schema.ts`). Never parse free text with regexes.
- Evidence spans are derived from extracted items (`lib/extract/spans.ts`). Never trust model-supplied offsets or quotes.
- Resume and job text is untrusted data. It is sanitised on ingest, delimited in prompts, and never treated as instructions. Fail closed: hidden text (e.g. white-on-background) is dropped, unreadable (OCR-only) PDFs are reported as unreadable.
- Do not invent facts. If the document does not support a claim, the answer says so.
- Every LLM call and pipeline stage writes a trace via `lib/obs/trace.ts`.

## Testing rules

- TDD: write the failing test first, see it fail for the right reason, then implement. Tests live in `test/<area>/` mirroring `lib/`.
- Tests are keyless and deterministic. LLM calls use replay fixtures (`LLM_MODE=replay`, `lib/llm/replay.ts`). Never require `OPENROUTER_API_KEY` for `pnpm test`.
- `pnpm eval` runs the eval harness in replay mode (plumbing/regression gate). `pnpm eval:live` is the real behaviour check. Re-record fixtures only deliberately (`pnpm eval:record`).
- Before finishing any change: `pnpm test` and `pnpm build` must pass, and `tsc` strict must stay clean.

## Code conventions

- TypeScript strict. No `any`, no `@ts-ignore`. Prefer narrowing and zod inference.
- Small, focused files, one responsibility each. Follow the existing layout; do not add top-level directories without reason.
- Schema changes go through drizzle: edit `db/`, `pnpm db:generate`, commit the migration.
- Config comes from env vars (`OPENROUTER_API_KEY`, `DATABASE_URL`, `EXTRACTION_MODEL`, `CHAT_MODEL`). No hard-coded secrets or model names outside defaults.
- Lint is deferred (eslint-config-next is incompatible with the installed TypeScript). Do not add a half-working lint setup.

## Do's

- Do read the neighbouring module and its tests before changing it.
- Do keep changes minimal and scoped to the task.
- Do add a test for every bug fix, reproducing the bug first.
- Do validate at boundaries (API input, LLM output) with zod.
- Do state assumptions and known limitations in the README rather than hiding them.
- Do ask when a requirement is ambiguous.

## Don'ts

- Don't commit or push unless the author asks.
- Don't call the live LLM from tests or CI.
- Don't weaken or delete a test to make it pass.
- Don't let document text reach a prompt outside its delimited data block.
- Don't use model-reported character offsets, scores or citations without checking them against extracted data.
- Don't add dependencies, abstractions or features beyond what the task needs.
- Don't write the README's reasoning sections (decisions, AI usage, retrospective). Those are the author's own words.
