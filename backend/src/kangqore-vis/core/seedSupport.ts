// Helpers shared by the KangqoreVis importers.
//
// Importers compare before they write. An unconditional upsert bumps a row's
// updatedAt even when nothing changed, and a published blueprint's updatedAt
// is its <lastmod> in /sitemap.xml: re-importing at every boot would tell
// crawlers that every page changed that day.

export interface ImportCounts {
  created: number;
  updated: number;
  unchanged: number;
}

export const emptyCounts = (): ImportCounts => ({ created: 0, updated: 0, unchanged: 0 });

/** `o` without its undefined values: undefined means "this field is not ours to set". */
export function definedOnly<T extends object>(o: T): Partial<T> {
  return Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined)) as Partial<T>;
}

function same(a: unknown, b: unknown): boolean {
  if (Array.isArray(a) || Array.isArray(b)) return JSON.stringify(a ?? []) === JSON.stringify(b ?? []);
  if (a instanceof Date && b instanceof Date) return a.getTime() === b.getTime();
  return a === b;
}

/** The entries of `desired` whose values differ from the same keys of `current`. */
export function changedFields<T extends object>(current: object, desired: T): Partial<T> {
  const row = current as Record<string, unknown>;
  return Object.fromEntries(
    Object.entries(desired).filter(([key, value]) => !same(row[key], value)),
  ) as Partial<T>;
}

export const hasChanges = (changes: object): boolean => Object.keys(changes).length > 0;
