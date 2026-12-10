/**
 * The shape a connected adapter's `fetch()` must return in `AdapterResult.data`
 * for OutcomeSyncService to persist it as a KangqoreVisOutcome row. The first
 * adapter to implement it is Google Search Console (adapters/GoogleSearchConsole.ts).
 */
export interface OutcomeRecord {
  metric: string;
  value: number;
  measuredAt: Date;
  blueprintId?: string;
  /** What the value measures: a page path, or "*" for the whole site. */
  subject?: string;
  /**
   * Set when the adapter re-reads data it has read before (Search Console
   * re-reads a rolling 28-day window every day). A record with a key updates
   * the row with that key instead of adding a duplicate.
   */
  dedupeKey?: string;
  raw?: unknown;
}
