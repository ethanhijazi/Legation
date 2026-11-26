/**
 * Trigger.dev background worker task boundary.
 *
 * Scheduled ingestion, extraction, reconciliation, and summary-drafting tasks
 * live under `src/trigger/` (configured in `trigger.config.ts`).
 *
 * - Card #06 adds the development no-op smoke task.
 * - Card #13 orchestrates the staged Comal County pipeline tasks.
 *
 * No live external service calls are implemented in Card #04.
 */
export const TRIGGER_TASK_BOUNDARY_VERSION = "0.1.0-scaffold" as const;
