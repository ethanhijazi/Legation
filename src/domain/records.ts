import type {
  AgendaItemKind,
  GovernmentDecisionState,
  IngestionState,
  JurisdictionSlug,
  PublicationState,
  ReviewAction,
} from "./states";

/**
 * Shared domain contracts for Legation v0.1.
 * No external service SDKs should be imported here.
 */

export interface OfficialDocumentVersion {
  id: string;
  jurisdiction: JurisdictionSlug;
  sourceId: string;
  sourceUrl: string;
  resolvedUrl: string | null;
  documentKind: "agenda" | "minutes" | "attachment";
  contentType: "application/pdf" | "text/html";
  sha256: string;
  byteSize: number;
  retrievedAtIso: string;
  supersedesVersionId: string | null;
}

export interface EvidenceSpan {
  id: string;
  documentVersionId: string;
  pageNumber: number | null;
  sectionLabel: string | null;
  charStart: number | null;
  charEnd: number | null;
  excerpt: string;
}

export interface CitedClaim {
  text: string;
  evidenceSpanIds: string[];
  attributedSpeaker: string | null;
}

export interface PublishedProposalSummary {
  id: string;
  jurisdiction: JurisdictionSlug;
  meetingExternalId: string;
  meetingDateIso: string;
  /** Printed section. Item numbers restart in each one. */
  itemSection: string;
  itemNumber: string;
  itemKind: AgendaItemKind;
  originalTitle: string;
  shortExplanation: string;
  proposedChange: string | null;
  adoptedMotion: string | null;
  affectedScope: string | null;
  decisionState: GovernmentDecisionState;
  publicationState: PublicationState;
  ingestionState: IngestionState;
  unknowns: string[];
  claims: CitedClaim[];
  officialSourceUrl: string;
  sourceRetrievedAtIso: string;
  summaryRevision: string;
  isSyntheticFixture: boolean;
}

export interface ReviewDecisionRecord {
  id: string;
  summaryVersionId: string;
  action: ReviewAction;
  reasonTag: string;
  reviewerId: string;
  createdAtIso: string;
}

/**
 * Source-specific connectors (implemented in Card #08) must satisfy this contract.
 */
export interface SourceAdapter {
  discover(index: string, window: DiscoveryWindow): DiscoveredMeeting[];
  readonly sourceId: string;
  readonly jurisdiction: JurisdictionSlug;
  readonly allowedHosts: readonly string[];
}

/**
 * Provider-agnostic AI summarization boundary (implemented in Card #15 using Google Gemini API).
 * Public page views must never invoke this interface.
 */
export interface SummarizerClient {
  readonly providerName: "google-gemini" | string;
  readonly modelId: string;
  readonly allowPrivateUserData: boolean;
}

export type DiscoveryWindow = { from: string; through: string; asOf: string };
export interface DiscoveredMeeting {
  externalId: string;
  meetingDate: string;
  title: string;
  cancelled: boolean;
  agenda: string | null;
  minutes: string | null;
  video: string | null;
  attachments: string[];
  minutesStatus: "available" | "pending" | "missing" | "not_expected";
}
