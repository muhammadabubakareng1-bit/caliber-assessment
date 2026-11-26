# Caliber

Caliber is a career intelligence assistant. Upload a resume and one or more job descriptions, and it extracts a structured profile and a structured list of requirements, reasons about the fit with cited evidence, summarises each job as a fit band, and lets you ask grounded questions about the result.

Fit is assessed requirement by requirement. The results link back to the job requirement and to resume evidence when a match is supported. Chat uses retrieval to bring relevant excerpts into each answer.

![Caliber fit constellation](docs/screenshots/04-constellation.png)

**Contents:** [Setup guide](#setup-guide) · [Using Caliber](#using-caliber-step-by-step) · [Screenshots](#screenshots) · [Architecture](#architecture) · [RAG/LLM approach](#ragllm-approach--decisions) · [Key technical decisions](#key-technical-decisions) · [Productionisation](#productionisation)

## Setup guide

### Prerequisites

| Requirement | Needed for | Notes |
| --- | --- | --- |
| Docker with Compose v2 | Running the full stack | The first build downloads dependencies and the local embedding model, which takes a few minutes |
| OpenRouter API key | Live extraction, matching, chat and interview prep | Create one at <https://openrouter.ai/keys>. Not needed to run tests or the replay demo below. |
| Node 22+ and pnpm 10 | Local development only | Optional if you only use Docker |

Ports used by default: `3000` (app) and `5436` (Postgres on the host).

### Option A: Docker Compose (recommended)

1. **Clone the repository.**

   ```bash
   git clone https://github.com/muhammadabubakareng1-bit/caliber-assessment.git
   cd caliber-assessment
   ```

2. **Create your environment file** and set your key.

   ```bash
   cp .env.example .env
   # edit .env and set OPENROUTER_API_KEY=sk-or-...
   ```

3. **Build and start the stack.**

   ```bash
   docker compose up --build
   ```

   Compose starts three services in order:

   | Service | What it does |
   | --- | --- |
   | `db` | Postgres 16 with pgvector, health-checked before anything else starts |
   | `migrate` | One-shot container that applies the drizzle migrations, then exits |
   | `app` | The Next.js server on <http://localhost:3000>, started only after `migrate` succeeds |

4. **Check that it is healthy.**

   ```bash
   curl http://localhost:3000/api/health
   # {"ok":true,"db":true}
   ```

5. **Open <http://localhost:3000>** and follow [Using Caliber](#using-caliber-step-by-step).

To stop the stack, run `docker compose down`. Add `-v` to also delete the database and cached model volumes.

### Option B: Local development

```bash
pnpm install --frozen-lockfile
cp .env.example .env              # set OPENROUTER_API_KEY
docker compose up -d db           # Postgres + pgvector only, on localhost:5436
pnpm db:migrate                   # apply the schema
pnpm dev                          # http://localhost:3000
```

### Option C: Keyless replay demo

You can click through the upload, overview, constellation, matrix and evidence screens without an API key. Replay mode serves the recorded model responses in `evals/fixtures/llm`. Those recordings only cover the eval documents, so use `evals/fixtures/docs/resume.txt` with `job-a.txt`, `job-b.txt` and `job-c.txt`. Chat and interview prep still need a live key.

Create `docker-compose.replay.yml`:

```yaml
services:
  app:
    environment:
      LLM_MODE: replay
      LLM_FIXTURE_DIR: /fixtures
      CHAT_MODEL: openai/gpt-4o-mini
    volumes:
      - ./evals/fixtures/llm:/fixtures:ro
```

Then start the stack with both files:

```bash
docker compose -f docker-compose.yml -f docker-compose.replay.yml up --build
```

The screenshots in this README were captured with this setup.

### Configuration

| Setting | Purpose | Sample configuration |
| --- | --- | --- |
| `OPENROUTER_API_KEY` | Live model calls | Supply your own key |
| `DATABASE_URL` | Postgres connection | `postgres://caliber:caliber@localhost:5436/caliber` from the host. Compose sets the container URL. |
| `EXTRACTION_MODEL` | Profile and requirement extraction. Also used for matching unless `MATCH_MODEL` is set. | `openai/gpt-4o-mini` |
| `MATCH_MODEL` | Optional override for requirement matching | Unset; falls back to `EXTRACTION_MODEL` |
| `CHAT_MODEL` | Chat scope check and streamed answer | `openai/gpt-4o` |
| `INTERVIEW_MODEL` | Optional override for interview question generation | Unset; falls back to `MATCH_MODEL` |
| `LLM_MODE` | `live` or `replay` (recorded fixtures) | `live` outside tests |

### Tests and evals

From the local development setup:

| Command | What it checks | Needs an API key? |
| --- | --- | --- |
| `pnpm exec tsc --noEmit` | Strict typecheck | No |
| `pnpm test` | Vitest unit and integration suite (needs the Postgres container) | No |
| `pnpm eval` | 20+ case eval harness in replay mode, the CI regression gate | No |
| `pnpm eval:live` | Same cases against the live model | Yes, `OPENROUTER_API_KEY` exported |
| `pnpm build` | Production Next.js build | No |

The first embedding run may download the bge-small model files.

## Using Caliber step by step

Sample documents live in [`sample-data/`](sample-data/): one resume and three job descriptions chosen to produce a strong, a moderate and a stretch fit. The app accepts text PDFs, Markdown and plain text, up to 10 job descriptions and 5 MiB per file.

### 1. Upload a resume and job descriptions

Choose one resume file and one or more job files, then click **Analyse**.

![Upload screen with a resume and three job files selected](docs/screenshots/01-upload.png)

### 2. Watch the ingest pipeline

Progress streams from `POST /api/ingest` over Server-Sent Events. Each document is parsed and sanitised, then the profile and requirements are extracted, each requirement is matched against evidence, and the extracted spans are indexed for retrieval.

![Ingest progress with parse, extract, match and index stages](docs/screenshots/02-ingest-progress.png)

### 3. Compare jobs in the overview

**Which should I go for?** ranks every job by fit band (strong, moderate or stretch) with met, partial and missing counts. Click a job to open it.

![Overview ranking jobs by fit band](docs/screenshots/03-overview.png)

### 4. Explore the fit constellation

You sit at the centre and each requirement is a node. Solid green lines are met, dashed amber lines are partial, and dotted red lines are missing. Each verdict also has its own shape, so colour is never the only signal.

![Fit constellation for a single job](docs/screenshots/04-constellation.png)

### 5. Open the evidence for a verdict

Click any node (or matrix cell) to see the verdict, the model's rationale, and the exact job line and resume line behind it, highlighted in the source text. **Show full context** expands the full documents.

![Evidence panel highlighting the matching job requirement and resume line](docs/screenshots/05-evidence.png)

### 6. Switch to the matrix view

**Matrix** lists every requirement with its verdict and marks nice-to-haves. Each verdict cell opens the same evidence panel.

![Requirements matrix with met, partial and missing verdicts](docs/screenshots/06-matrix.png)

### 7. Ask grounded questions

Under **Ask about your fit**, ask questions such as "Which requirements need the most interview preparation?" or "Do I meet the Kubernetes requirement?". Answers cite the retrieved resume and job spans. If the resume does not mention something, the assistant says so instead of inventing an answer. It declines off-topic questions. This step needs a live `OPENROUTER_API_KEY`.

### 8. Generate interview prep

**Interview prep → Generate questions** produces likely interview questions aimed at your weakest requirements for the selected job. This step also needs a live key.

### Troubleshooting

| Symptom | Fix |
| --- | --- |
| `port is already allocated` on 3000 or 5436 | Stop the other service, or change the host port in `docker-compose.yml` |
| Ingest fails immediately | Check that `OPENROUTER_API_KEY` is set in `.env`, then run `docker compose up -d` again to recreate the app with it |
| "LLM replay fixture missing" | In replay mode only the eval documents in `evals/fixtures/docs` have recordings |
| A PDF is reported as unreadable | Scanned PDFs have no text layer and there is no OCR step. Export a text PDF or use `.txt` or `.md` |
| Chat returns HTTP 500 | Chat needs a live key. It does not work in replay mode |

## Architecture

![Caliber architecture](docs/architecture.svg)

One `docker compose up` runs a Next.js app and a Postgres 16 database with pgvector. Live extraction, matching, chat and interview preparation use OpenRouter. Embeddings run in the Node.js process via Transformers.js.

Data flow:

1. Upload a resume and job descriptions through `POST /api/ingest`, which streams progress over Server-Sent Events.
2. Parse and sanitise (`lib/ingest`): text extraction with pdfjs; hidden, white-on-background, zero-width, and tag characters are stripped; unreadable files fail closed.
3. Structured extraction (`lib/extract`): a typed profile and typed job requirements, validated with zod, with source spans located in code against the sanitised text.
4. Reasoned matching (`lib/match`): each requirement is judged met, partial, or missing against profile evidence. The model returns indices into enumerated items; code maps those to the item's own span, so the cited offsets come from a known source span.
5. Summary and bands (`lib/match/summary.ts`): met, partial, and missing counts become a fit band (strong, moderate, stretch).
6. Retrieval (`lib/retrieval`): extracted items are embedded and stored in pgvector; questions run a similarity search filtered to the session.
7. Grounded chat (`lib/chat`): answers cite retrieved spans or state that the resume does not mention something; interview questions are generated from the weakest requirements (`lib/interview`).
8. Observability (`lib/obs`): structured calls with trace context and completed chat streams record model, tokens, estimated cost, and latency. The session-scoped `GET /api/traces` endpoint also exposes debugging context, including prompts.

Layout: `app/` (UI and API routes), `lib/` (domain logic), `db/` (drizzle schema and migrations), `evals/` (harness and fixtures), `test/` (mirrors `lib/`).

### Tech stack

- Next.js 16, React 19, TypeScript (strict)
- Postgres 16 with pgvector, drizzle ORM
- Vercel AI SDK with the OpenRouter provider
- Local embeddings via `@huggingface/transformers` (bge-small-en-v1.5)
- zod for schema validation, pdfjs-dist for PDF parsing
- Vitest with Testing Library, GitHub Actions CI
- Docker and docker compose

## RAG/LLM approach & decisions

**Structured extraction before retrieval.** A resume plus a few job descriptions is small enough to process directly. Chunking those documents and matching by cosine similarity would throw away the structure that matters (which requirement, met by which experience) and produce fuzzy, unexplainable matches. Instead, Caliber extracts a typed profile and a typed set of requirements, then reasons each requirement to a verdict with a cited span. Vectors are kept only for chat retrieval over the small corpus, where similarity genuinely helps find the relevant line to ground an answer. This keeps every verdict explainable and testable.

**Model choices.** The sample configuration uses `openai/gpt-4o-mini` for structured extraction and matching and `openai/gpt-4o` for chat. Using the smaller model for the repeated structured calls limits cost per job. The larger model is reserved for the open-ended answer path and its scope check. Using one model across both paths would simplify evaluation and configuration. OpenRouter and the environment variables make it possible to test that tradeoff with the live eval.

**Embedding model.** Local `bge-small-en-v1.5` (384-dim). A small English model fits the scope of the demo and avoids a separate embedding API. Local inference adds a model download, cold-start latency and memory usage. A hosted model would move that compute out of the application and add a network call and provider dependency. The model is baked into the Docker image at build time.

**Vector store.** pgvector inside the same Postgres instance. Keeping embeddings in Postgres lets retrieval join directly to session-owned documents. A dedicated vector store would add another service and a synchronization path.

**Orchestration.** The Vercel AI SDK handles schema-constrained generation and chat streaming. Structured calls pass through a record/replay wrapper. The pipeline is explicit code rather than an agent framework, because the steps are fixed, ordered, and worth auditing.

**Prompt and context management.** Document text is wrapped in delimited blocks and labelled as untrusted data, and the model is instructed never to follow instructions found inside it. Prompts carry only the slices they need (enumerated profile items, requirements, retrieved spans), not entire documents where it can be avoided.

**Guardrails.**
- Injection defense at parse time (strip hidden, white-on-background, zero-width, and Unicode tag characters) and at every LLM boundary (delimiter isolation and tag neutralisation).
- Evidence integrity: the model returns indices into enumerated items; code resolves the span from the item itself, so a verdict cannot cite an invented offset. A met or partial without a valid supporting item is downgraded to missing.
- Refuse to invent: unsupported chat questions answer that the resume does not mention it; off-topic questions are declined.
- Schema validation with zod on every structured output, with one bounded repair retry before failing.

**Quality and observability.** A 20+ case eval harness (`evals/`) covers verdicts, evidence presence, the downgrade rules, injection resistance, refuse-to-invent, and scope. It runs in two modes: replay (deterministic, keyless, the CI regression gate) and live (`pnpm eval:live`, the real behaviour check). Chat retrieves the six closest extracted spans across the current session, adds match results for the selected job when available, and runs a scope and evidence check before streaming. Citation offsets are resolved from retrieved snippets. The live eval is needed to measure whether the model’s claims actually follow from those snippets.

## Key technical decisions

1. **Structured extraction and reasoned matching instead of RAG.** The headline decision. It makes the fit matrix and per-cell evidence possible, which chunk-embed-retrieve cannot.
2. **Evidence spans resolved in code from extracted items.** This guarantees that offsets refer to a source excerpt. Whether the excerpt supports the verdict is a separate quality question for live eval and review.
3. **One Postgres with pgvector rather than a separate vector database.** Simpler operations and a single `docker compose`.
4. **Local embeddings rather than a hosted embedding API.** A single key, reproducible and keyless CI, acceptable accuracy because the corpus is small.
5. **A record and replay seam around the LLM.** Deterministic, keyless tests and CI, while the live eval stays the real behaviour check.
6. **A single all-TypeScript app rather than a separate Python service.** One language, one deploy, less glue, so effort went into the product and the guardrails.

## Engineering standards

Followed:

- Test-first where it pays off: parsers, the sanitiser, span mapping, the matcher and its downgrade rules, summary bands, retrieval, and the guardrails.
- Strict TypeScript, Zod validation of structured model outputs, small focused modules.
- Deterministic, keyless unit tests plus a two-mode eval harness.
- GitHub Actions CI with a pgvector service and migrations before the tests.
- Docker Compose with a one-shot migration service that must complete before the app starts.
- Accessibility baseline: labelled controls, roles, visible focus, and `prefers-reduced-motion` support. Verdicts are never communicated by colour alone.
- Secrets via environment only.

Consciously skipped:

- Lint. `eslint-config-next` pulls in a typescript-eslint version that does not support the installed TypeScript, so there is no lint step (see `.github/workflows/ci.yml`). CI runs strict typechecking, unit tests and replay evals.
- End-to-end browser tests. Unit tests, the eval harness, and manual checks cover the flows.
- Authentication, multi-tenant isolation, and horizontal scaling (see Productionisation).
- Exhaustive file-format support (see Known limitations).

## How I used AI tools in development

This project was built with an AI coding assistant, under an explicit, test-first, review-gated workflow rather than free-form prompting. Each unit of work was specified up front, implemented behind tests, and then checked by a separate review pass before the next one started. The rules the assistant worked under are committed in [`docs/ai-coding-guidelines.md`](docs/ai-coding-guidelines.md), including the do's and don'ts.

The assistant was fast at mechanical work: wiring, boilerplate, test scaffolding, and applying a decision consistently across files. The engineering judgment was directed, not delegated: the structured-extraction thesis, the guardrail design, the evidence-integrity rule, what to test, and what to cut. Where the assistant proposed something unjustified, it was overruled. Two concrete examples: trusting model-reported evidence offsets (rejected in favour of resolving spans from extracted items), and wording that implied the replay eval proved model behaviour when its fixtures were scripted (corrected so replay is labelled a plumbing and regression gate, with live as the real check).

## Screenshots

These were captured from a local `docker compose` run with the keyless replay setup ([Option C](#option-c-keyless-replay-demo)). They are stored in [`docs/screenshots/`](docs/screenshots/).

| | |
| --- | --- |
| ![Upload](docs/screenshots/01-upload.png) **Upload** | ![Ingest progress](docs/screenshots/02-ingest-progress.png) **Ingest progress** |
| ![Overview](docs/screenshots/03-overview.png) **Overview** | ![Constellation](docs/screenshots/04-constellation.png) **Fit constellation** |
| ![Evidence](docs/screenshots/05-evidence.png) **Evidence panel** | ![Matrix](docs/screenshots/06-matrix.png) **Requirements matrix** |

The architecture diagram is in [Architecture](#architecture).

## Known limitations

- White-on-background (hidden) text is dropped during sanitising, by design (fail closed). Legitimate text styled that way would be lost.
- OCR-only (scanned) PDFs have no text layer and are reported as unreadable. There is no OCR step.
- Re-ingesting replaces the entire session working set: all prior resume and job documents are deleted, not just the resume.
- No authentication or multi-user isolation. Sessions are an anonymous cookie.
- Eval replay mode verifies plumbing and regressions only. The live eval (`pnpm eval:live`) is the real behaviour check, and its fixtures should be recorded from the live model before relying on replay for behaviour.
- A full test run can exit nonzero if Postgres terminates a connection while tearing down a scratch database. Both verification runs passed all 92 assertions and reported a teardown error. The replay eval passed all 22 cases.
- Lint is deferred (see Engineering standards).

## Productionisation

An AWS deployment could start with the existing Next.js container on ECS Fargate behind an Application Load Balancer, and private RDS for PostgreSQL with pgvector. Build and publish images to ECR, apply migrations as a deployment task, and use infrastructure as code to provision staging and production. Enable backups and test restoring them before accepting real resumes. [AWS Fargate documentation](https://docs.aws.amazon.com/AmazonECS/latest/developerguide/AWS_Fargate.html) · [RDS PostgreSQL extension versions](https://docs.aws.amazon.com/AmazonRDS/latest/PostgreSQLReleaseNotes/postgresql-extensions.html)

- **Protect candidate data before launch.** Add authentication and tenant-level authorization for documents, results, vectors and traces. Encrypt uploads in private S3, scan and size-limit files before parsing, define retention and deletion rules for uploads and derived data, and review which resume fields can be sent to the model provider. Remove prompt text and retrieved excerpts from production telemetry by default. Store service credentials in Secrets Manager.
- **Move ingestion off the request path.** After upload, enqueue a job in SQS and have separate Fargate workers parse, extract, match and embed. Persist progress and let the UI poll or reconnect to a status stream. Use idempotent writes, bounded retries and a dead-letter queue. Publish a completed batch as a new version so a failed rerun leaves the previous results available. [SQS visibility timeouts and redelivery](https://docs.aws.amazon.com/AWSSimpleQueueService/latest/SQSDeveloperGuide/sqs-visibility-timeout.html)
- **Scale against measured bottlenecks.** Scale API replicas on request load and workers on queue age and depth, with concurrency caps for Postgres and the LLM provider. Keep embeddings on warm workers initially. Measure session-filtered search latency and retrieval recall before adding an approximate index or moving to a separate vector service. Add per-tenant quotas, model timeouts and spend limits.
- **Operate the service.** Export redacted traces and metrics with OpenTelemetry. Monitor upload-to-results time, failed jobs, chat time to first token, and estimated cost per completed batch. Add an in-container ingest smoke test and run live evals before releasing model or prompt changes, tracking evidence correctness and unsupported-answer behavior. Roll model changes out gradually and retain the previous configuration for rollback.

## What I'd do differently

- Record real live eval fixtures from the start, so replay is a true behaviour regression gate rather than only a plumbing check.
- Verify the containerised embedding path with a full in-container ingest in CI, not just a build-time model warmup.
- Add a small set of end-to-end tests for the upload-to-results flow.
- Canonicalise skills across jobs to support a true shared requirements matrix and cross-job ranking, beyond the current comparison strip.
- Move ingest onto a queue earlier, so batch uploads and cold model loads never sit on a request.
- Revisit lint once the toolchain supports the installed TypeScript.
