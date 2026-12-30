import type {
  AgendaItemKind,
  GovernmentDecisionState,
  JurisdictionSlug,
  PublicationState,
} from "./states";

/** Database wire format for public.published_proposals. No internal review metadata. */
export interface PublishedProposalRow {
  id: string;
  item_id: string;
  revision: number;
  jurisdiction: JurisdictionSlug;
  meeting_external_id: string;
  meeting_date: string;
  item_number: string;
  item_kind: AgendaItemKind;
  original_title: string;
  short_explanation: string;
  proposed_change: string | null;
  affected_scope: string | null;
  unknowns: string[];
  decision_state: GovernmentDecisionState | null;
  adopted_motion: string | null;
  source_retrieved_at: string;
  official_source_url: string;
  item_section: string;
}

export interface SummaryVersionRow {
  id: string;
  item_id: string;
  decision_event_id: string | null;
  revision: number;
  supersedes_id: string | null;
  short_explanation: string;
  proposed_change: string | null;
  affected_scope: string | null;
  unknowns: string[];
  model_version: string;
  prompt_version: string;
  schema_version: string;
  created_at: string;
  publication_state: PublicationState;
}

export interface JobRunRow {
  id: string;
  source_id: string;
  job_key: string;
  attempt: number;
  status: "running" | "succeeded" | "failed";
  started_at: string;
  finished_at: string | null;
}

export interface ValidationResultRow {
  id: string;
  summary_version_id: string;
  passed: boolean;
  findings: unknown;
  created_at: string;
}
