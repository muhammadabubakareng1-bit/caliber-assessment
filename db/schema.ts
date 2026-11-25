import { sql } from "drizzle-orm";
import {
  index, integer, jsonb, pgTable, real, text, timestamp, uuid, vector,
} from "drizzle-orm/pg-core";

/** Char range into a document's sanitised_text. */
export type Span = { start: number; end: number };

const id = () => uuid("id").primaryKey().default(sql`gen_random_uuid()`);
const createdAt = () => timestamp("created_at", { withTimezone: true }).notNull().defaultNow();

export const sessions = pgTable("sessions", { id: id(), createdAt: createdAt() });

export const documents = pgTable("documents", {
  id: id(),
  sessionId: uuid("session_id").notNull().references(() => sessions.id, { onDelete: "cascade" }),
  kind: text("kind", { enum: ["resume", "job"] }).notNull(),
  filename: text("filename").notNull(),
  rawText: text("raw_text").notNull(),
  sanitisedText: text("sanitised_text").notNull(),
  createdAt: createdAt(),
}, (t) => [index("documents_session_idx").on(t.sessionId)]);

export const profiles = pgTable("profiles", {
  id: id(),
  documentId: uuid("document_id").notNull().references(() => documents.id, { onDelete: "cascade" }),
  dataJsonb: jsonb("data_jsonb").notNull(),
});

export const requirements = pgTable("requirements", {
  id: id(),
  jobDocumentId: uuid("job_document_id").notNull().references(() => documents.id, { onDelete: "cascade" }),
  text: text("text").notNull(),
  category: text("category", { enum: ["must", "nice"] }).notNull(),
  sourceSpan: jsonb("source_span").$type<Span>(),
}, (t) => [index("requirements_job_idx").on(t.jobDocumentId)]);

export const matches = pgTable("matches", {
  id: id(),
  jobDocumentId: uuid("job_document_id").notNull().references(() => documents.id, { onDelete: "cascade" }),
  requirementId: uuid("requirement_id").notNull().references(() => requirements.id, { onDelete: "cascade" }),
  verdict: text("verdict", { enum: ["met", "partial", "missing"] }).notNull(),
  confidence: real("confidence").notNull(),
  rationale: text("rationale").notNull(),
  evidenceProfileSpan: jsonb("evidence_profile_span").$type<Span>(),
  evidenceRequirementSpan: jsonb("evidence_requirement_span").$type<Span>(),
}, (t) => [index("matches_job_idx").on(t.jobDocumentId)]);

export const jobSummaries = pgTable("job_summaries", {
  jobDocumentId: uuid("job_document_id").primaryKey().references(() => documents.id, { onDelete: "cascade" }),
  metCount: integer("met_count").notNull(),
  partialCount: integer("partial_count").notNull(),
  missingCount: integer("missing_count").notNull(),
  band: text("band", { enum: ["strong", "moderate", "stretch"] }).notNull(),
});

export const embeddings = pgTable("embeddings", {
  id: id(),
  documentId: uuid("document_id").notNull().references(() => documents.id, { onDelete: "cascade" }),
  spanStart: integer("span_start").notNull(),
  spanEnd: integer("span_end").notNull(),
  text: text("text").notNull(),
  vector: vector("vector", { dimensions: 384 }).notNull(),
}, (t) => [index("embeddings_document_idx").on(t.documentId)]);

export const traces = pgTable("traces", {
  id: id(),
  sessionId: uuid("session_id").references(() => sessions.id, { onDelete: "cascade" }),
  kind: text("kind").notNull(),
  model: text("model").notNull(),
  prompt: text("prompt").notNull(),
  inputTokens: integer("input_tokens"),
  outputTokens: integer("output_tokens"),
  costUsd: real("cost_usd"),
  latencyMs: integer("latency_ms"),
  retrievedJsonb: jsonb("retrieved_jsonb"),
  createdAt: createdAt(),
});
