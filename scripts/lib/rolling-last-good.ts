/**
 * Rolling last-good: carry each build's fallback snapshots into the next.
 *
 * `withFallback` (src/lib/resilient.ts) writes a loader's output to
 * data/snapshots/last-good/<cacheName>.json when a fetch succeeds, and reads it
 * back when one fails. A production build runs on Vercel, where those writes
 * are thrown away with the build container, so every fallback served the
 * copy committed to git: in December 2026, 76 of 147 recorded a fetch from
 * June or earlier.
 *
 * So each build publishes the snapshots it ended with under `/_last-good/`
 * (scripts/build/publish-last-good.ts), and `data-refresh.yml` downloads them
 * over the committed ones before the next deploy
 * (scripts/ci/pull-last-good.ts). The files are the ones `withFallback` wrote,
 * byte for byte, so no loader-to-file mapping is needed. The one exception is a
 * loader that has just gained rows: `committedOnlyRows` adds them.
 *
 * This module decides, per file, whether production's copy may replace the
 * local one. It never makes a fallback older, never brings back a snapshot
 * whose loader is gone, and never writes a file that does not look like a
 * snapshot.
 */

export const LAST_GOOD_PATH = "_last-good";
export const INDEX_FILE = "index.json";
/** Larger than any snapshot (the largest is about 60 KB) by a wide margin. */
export const MAX_SNAPSHOT_BYTES = 5 * 1024 * 1024;

/** `withFallback` refuses any other cache name, so no other file is a snapshot. */
const CACHE_NAME = /^[a-z0-9][a-z0-9-]*$/;

export interface LastGoodIndex {
  builtAt: string;
  files: string[];
}

/** The snapshot file names in a published index, or null when it is not one. */
export function parseIndex(value: unknown): LastGoodIndex | null {
  if (typeof value !== "object" || value === null) return null;
  const { builtAt, files } = value as { builtAt?: unknown; files?: unknown };
  if (typeof builtAt !== "string" || !Array.isArray(files)) return null;
  return { builtAt, files: files.filter((f): f is string => typeof f === "string" && isSnapshotFileName(f)) };
}

export function isSnapshotFileName(name: string): boolean {
  return name.endsWith(".json") && CACHE_NAME.test(name.slice(0, -".json".length));
}

function timeOf(value: unknown): number | null {
  if (typeof value !== "string") return null;
  const ms = Date.parse(value);
  return Number.isFinite(ms) ? ms : null;
}

interface DatedRecord {
  lastSuccessAt?: unknown;
  lastUpdated?: unknown;
  sourceStatus?: unknown;
}

/** The objects of a snapshot with a date, at the top level or one level down, the two shapes `withFallback` writes. */
function datedRecords(parsed: unknown): DatedRecord[] {
  if (typeof parsed !== "object" || parsed === null) return [];
  return [parsed, ...Object.values(parsed)].filter((v: unknown): v is DatedRecord =>
    typeof v === "object" && v !== null && ("lastSuccessAt" in v || "lastUpdated" in v));
}

function newestOf(times: Array<number | null>): number | null {
  return times.reduce((newest, t) => (t !== null && (newest === null || t > newest) ? t : newest), null);
}

/** The newest fetch time a snapshot records: `lastSuccessAt` or, failing that, `lastUpdated`. Null when it records none. */
export function newestStamp(parsed: unknown): number | null {
  return newestOf(datedRecords(parsed).map((r) => timeOf(r.lastSuccessAt) ?? timeOf(r.lastUpdated)));
}

/**
 * The end of the data in a snapshot that does not say when it was fetched, or null.
 * A run that finds old data, or that reads a relay's copy, marks the record
 * `degraded` or `cached` and gives it a fetch time no later than the end of its
 * data. `stampLive` (src/lib/resilient.ts) leaves both as they are.
 */
function endOfUndatedData(parsed: unknown): number | null {
  const records = datedRecords(parsed);
  const undated = records.every((r) => {
    const fetchedAt = timeOf(r.lastSuccessAt);
    const end = timeOf(r.lastUpdated);
    return (r.sourceStatus === "degraded" || r.sourceStatus === "cached") && fetchedAt !== null && end !== null && fetchedAt <= end;
  });
  return undated ? newestOf(records.map((r) => timeOf(r.lastUpdated))) : null;
}

/**
 * A row's committed copy is added to production's file only this long after its
 * fetch. Its loader has had its own copy published long before that, and a row
 * the loader has dropped since must not come back for good.
 */
const COMMITTED_ROW_MAX_AGE_MS = 30 * 24 * 3_600_000;

/** Whether a snapshot is a map of region records, as opposed to one record or something else. */
function isRowMap(v: unknown): v is Record<string, { regionId: string }> {
  if (typeof v !== "object" || v === null || Array.isArray(v)) return false;
  const rows = Object.values(v) as Array<{ regionId?: unknown } | null>;
  return rows.length > 0 && rows.every((r) => typeof r?.regionId === "string");
}

/**
 * The rows that only the local copy of a snapshot has, by key. A change that
 * gives a loader new rows commits a copy with them in it. Production's file is
 * from before that change, so taking it as it is would leave the new rows
 * without a fallback in the first build that has to fetch them.
 */
export function committedOnlyRows(input: { remote: unknown; local: unknown; now: Date }): Record<string, unknown> {
  const { remote, local, now } = input;
  if (!isRowMap(remote) || !isRowMap(local)) return {};
  return Object.fromEntries(
    Object.entries(local).filter(([key, row]) => {
      const fetchedAt = newestStamp(row);
      return !(key in remote) && fetchedAt !== null && now.getTime() - fetchedAt <= COMMITTED_ROW_MAX_AGE_MS;
    }),
  );
}

const shapeOf = (v: unknown): string => (Array.isArray(v) ? "array" : v === null ? "null" : typeof v);

export type Decision = { take: true; reason: string } | { take: false; reason: string };

/**
 * Whether production's copy of `<name>` may replace the local one.
 * `local` is the parsed local file, or undefined when there is none;
 * `knownName` says the name is committed or matches a current loader file.
 */
export function decide(input: {
  name: string;
  remote: unknown;
  local: unknown | undefined;
  knownName: boolean;
  now: Date;
}): Decision {
  const { remote, local, knownName, now } = input;
  if (!knownName) return { take: false, reason: "no committed snapshot or loader of that name" };
  if (typeof remote !== "object" || remote === null) return { take: false, reason: "not a JSON object or array" };
  if (local !== undefined && shapeOf(local) !== shapeOf(remote)) {
    return { take: false, reason: `shape changed (${shapeOf(local)} -> ${shapeOf(remote)})` };
  }
  const remoteAt = newestStamp(remote);
  if (remoteAt === null) return { take: false, reason: "records no fetch time" };
  // An hour of clock skew, as scripts/lib/deploy-freshness.ts allows.
  if (remoteAt > now.getTime() + 3_600_000) return { take: false, reason: "fetch time in the future" };
  const localAt = local === undefined ? null : newestStamp(local);
  if (localAt !== null && remoteAt <= localAt) {
    const localEnd = newestOf(datedRecords(local).map((r) => timeOf(r.lastUpdated)));
    const remoteEnd = endOfUndatedData(remote);
    if (localEnd !== null && remoteEnd !== null && remoteEnd > localEnd) return { take: true, reason: "newer data" };
    return { take: false, reason: remoteAt < localAt ? "older than the local copy" : "same as the local copy" };
  }
  return { take: true, reason: local === undefined ? "new file" : "newer" };
}
