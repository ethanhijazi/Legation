/**
 * Strict v0.1 jurisdiction and state boundaries.
 *
 * Ingestion state, review/publication state, and government decision state
 * must remain strictly independent across schema, pipeline, and UI.
 */

export const V01_JURISDICTION_SLUG = "comal-county-commissioners-court" as const;

export type JurisdictionSlug = typeof V01_JURISDICTION_SLUG;

export type AppEnvironment = "development" | "test" | "production";

export type IngestionState =
  | "discovered"
  | "fetched"
  | "extracted"
  | "normalized"
  | "reconciled"
  | "failed"
  | "stale"
  | "source_revised";

export type PublicationState =
  | "draft"
  | "validation_blocked"
  | "pending_review"
  | "published"
  | "rejected"
  | "retracted"
  | "superseded";

export type GovernmentDecisionState =
  | "scheduled"
  | "hearing_held"
  | "amended"
  | "deferred"
  | "withdrawn"
  | "approved"
  | "rejected"
  | "unknown_pending_minutes";

export type AgendaItemKind =
  | "actionable_proposal"
  | "consent_routine"
  | "public_hearing"
  | "discussion_informational"
  | "executive_session"
  | "unknown";

export type ReviewAction = "publish" | "reject" | "request_new_summary";
