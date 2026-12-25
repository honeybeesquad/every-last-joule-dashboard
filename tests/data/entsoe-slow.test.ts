/**
 * The ENTSO-E loader when ENTSO-E is slow. 2026-09-29, run 36572293601: zone
 * requests timed out one by one, the loader hit withFallback's 180 s deadline,
 * and withFallback served data/snapshots/last-good/entsoe.json whole: 54 of the
 * 72 zones as June data marked `degraded`, the 18 the snapshot lacks dropped,
 * every zone fetched before the deadline thrown away.
 *
 * These run the loader for real (all its zones, withFallback's stamping, the
 * fetch layer's timeouts, retries and aborts) against a stubbed `fetch` and
 * fake timers, with the build prefetch's knobs (a deadline of 180 s, and 15 s and
 * one retry per request, for which the loader has its own values).
 * Time is faked, so 180 s of stall costs milliseconds and the timings asserted
 * here are exact. The snapshot is a temp directory: nothing here reads or
 * writes data/snapshots except the last test, which only reads.
 */
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { collectEntsoeZones, loadEntsoe, ZONES } from "../../src/data/entsoe.json";
import { noteWithRate } from "../../src/lib/entsoe";
import { resetFetchDeadlineForTests } from "../../src/lib/fetch";
import type { RegionData } from "../../src/lib/types";

const GERMANY_XML = readFileSync(join(__dirname, "../fixtures/entsoe-germany-7d.xml"), "utf8");
// What ENTSO-E answers, with HTTP 200, when a zone has no data in the window.
const NO_DATA_XML =
  '<?xml version="1.0" encoding="UTF-8"?><Acknowledgement_MarketDocument xmlns="urn:iec62325.351:tc57wg16:451-1:acknowledgementdocument:7:0">' +
  "<Reason><code>999</code><text>No matching data found</text></Reason></Acknowledgement_MarketDocument>";

const INCIDENT = new Date("2026-09-29T13:02:57.000Z"); // when the refresh started
const JUNE = "2026-06-17T04:11:31.459Z"; // when every zone in the committed snapshot last succeeded
const LAST_GOOD_TWH = 1.5; // a value no fetch of the fixture produces

// How undici fails on a network error: "fetch failed", with the reason in `cause`. A host with several
// addresses fails as an AggregateError with no message of its own; some causes carry only a code.
const REJECTIONS = {
  reset: () => Object.assign(new TypeError("fetch failed"), { cause: new Error("read ECONNRESET") }),
  refused: () =>
    Object.assign(new TypeError("fetch failed"), {
      cause: Object.assign(
        new AggregateError([new Error("connect ECONNREFUSED ::1:443"), new Error("connect ECONNREFUSED 192.0.2.1:443")], ""),
        { code: "ECONNREFUSED" },
      ),
    }),
  codeOnly: () => Object.assign(new TypeError("fetch failed"), { cause: Object.assign(new Error(""), { code: "ENOTFOUND" }) }),
  noMessage: () => new Error(""),
};
// `slow:<ms>` answers like "fast", after that long, unless the request is aborted first.
type Behaviour = "fast" | "hang" | "empty" | "http500" | keyof typeof REJECTIONS | `slow:${number}`;
type Zone = (typeof ZONES)[number];

const key = (domain: string, psrType: string) => `${domain}|${psrType}`;
const isAllowEmpty = (z: Zone) => "allowEmpty" in z && z.allowEmpty;
const isUnpublished = (z: Zone) => "wasteStatus" in z && z.wasteStatus === "unpublished";
const withTechnologies = (z: Zone) => z.technologies.length > 0;
/** The unpublished zones that came after June, at the end of the list: the snapshot has no record for them. */
const isNew = (z: Zone) => isAllowEmpty(z) && ZONES.indexOf(z) > ZONES.findIndex((other) => other.id === "moldova-solar");

/** A record that an earlier build made with the rate and the note that the zone has today. */
function lastGood(id: string, lastSuccessAt = JUNE): RegionData {
  return {
    regionId: id,
    profile: Array(24).fill(0.1),
    latestProfile: null,
    totalTWh: LAST_GOOD_TWH,
    peakGW: 0.2,
    lastUpdated: lastSuccessAt,
    lastSuccessAt,
    sourceNote: noteWithRate(ZONES.find((z) => z.id === id)!),
    sourceStatus: "live",
    generationProfile: Array(24).fill(1),
    generationTotalTWh: 10,
  };
}

describe("the ENTSO-E loader when ENTSO-E is slow", () => {
  let root: string;
  let behaviours: Map<string, Behaviour>;
  let requests: { domain: string; psrType: string; at: number }[];
  let warned: string[]; // what the loader wrote to console.warn and console.error, a line per call
  let errored: string[];
  const said = (...lines: string[][]) => lines.flat().join("\n");

  /** Every technology of the zones `pick` selects behaves as `how`; the rest answer fast. */
  const setBehaviour = (how: Behaviour, pick: (z: Zone, i: number) => boolean) => {
    ZONES.forEach((z, i) => {
      if (!pick(z, i)) return;
      for (const t of z.technologies) behaviours.set(key(z.domain, t.psrType), how);
    });
  };
  const byId = (...ids: string[]) => (z: Zone) => ids.includes(z.id);

  const writeSnapshot = (records: Record<string, RegionData>) => {
    const dir = join(root, "data", "snapshots", "last-good");
    mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, "entsoe.json"), JSON.stringify(records));
  };
  /** June's snapshot, without the zones that came later. */
  const junesSnapshot = (lastSuccessAt = JUNE) =>
    Object.fromEntries(ZONES.filter((z) => !isNew(z)).map((z) => [z.id, lastGood(z.id, lastSuccessAt)]));

  /** Starts the loader at INCIDENT and lets `ms` of fake time pass. */
  async function runFor(ms: number, load: () => Promise<Record<string, RegionData>> = loadEntsoe) {
    const started = Date.now();
    let finishedAt: number | undefined;
    const done = load().then((r) => {
      finishedAt = Date.now();
      return r;
    });
    done.catch(() => {}); // a rejection is asserted by the caller, not reported as unhandled meanwhile
    await vi.advanceTimersByTimeAsync(ms);
    return { done, started, elapsed: () => (finishedAt === undefined ? undefined : finishedAt - started) };
  }

  beforeEach(() => {
    root = mkdtempSync(join(tmpdir(), "elj-entsoe-slow-"));
    vi.spyOn(process, "cwd").mockReturnValue(root);
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "Date"] });
    vi.setSystemTime(INCIDENT);
    vi.stubEnv("ENTSOE_API_TOKEN", "test-dummy-token");
    // The build prefetch's knobs, which the incident ran under.
    vi.stubEnv("LOADER_DEADLINE_MS", "180000");
    vi.stubEnv("LOADER_FETCH_TIMEOUT_MS", "15000");
    vi.stubEnv("LOADER_FETCH_RETRIES", "1");
    // Fewer at a time than in a build, so that the stop falls before the end of the list.
    vi.stubEnv("ENTSOE_ZONE_CONCURRENCY", "12");
    resetFetchDeadlineForTests();

    behaviours = new Map();
    requests = [];
    vi.stubGlobal("fetch", (input: string | URL | Request, init?: RequestInit): Promise<Response> => {
      const params = new URL(String(input)).searchParams;
      const domain = params.get("in_Domain") ?? "";
      const psrType = params.get("psrType") ?? "";
      requests.push({ domain, psrType, at: Date.now() });
      const how = behaviours.get(key(domain, psrType)) ?? "fast";
      if (how === "fast") return Promise.resolve(new Response(GERMANY_XML));
      if (how === "empty") return Promise.resolve(new Response(NO_DATA_XML));
      if (how === "http500") {
        return Promise.resolve(new Response("upstream error", { status: 500, statusText: "Internal Server Error" }));
      }
      if (how in REJECTIONS) return Promise.reject(REJECTIONS[how as keyof typeof REJECTIONS]());
      // Like a real fetch, "hang" never answers and "slow" answers late; both reject when the signal aborts.
      return new Promise<Response>((resolve, reject) => {
        const timer = how === "hang" ? undefined : setTimeout(() => resolve(new Response(GERMANY_XML)), Number(how.slice("slow:".length)));
        const abort = () => {
          clearTimeout(timer);
          reject(new DOMException("This operation was aborted", "AbortError"));
        };
        if (init?.signal?.aborted) return abort();
        init?.signal?.addEventListener("abort", abort, { once: true });
      });
    });
    warned = [];
    errored = [];
    vi.spyOn(console, "warn").mockImplementation((...args: unknown[]) => void warned.push(args.map(String).join(" ")));
    vi.spyOn(console, "error").mockImplementation((...args: unknown[]) => void errored.push(args.map(String).join(" ")));
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    resetFetchDeadlineForTests();
    rmSync(root, { recursive: true, force: true });
  });

  it("gives every zone a distinct request, so the scenarios below can tell them apart", () => {
    const keys = ZONES.flatMap((z) => z.technologies.map((t) => key(z.domain, t.psrType)));
    expect(new Set(keys).size).toBe(keys.length);
  });

  describe("the 29 Sep incident: ENTSO-E stops answering after the first zones", () => {
    // The loader gets to them after the zones that the snapshot lacks, and stops before the end of the list.
    const FRESH = 6;
    const isFresh = (z: Zone) => ZONES.indexOf(z) < FRESH;

    it("returns at 90% of its budget, before the deadline, with a record for every zone", async () => {
      writeSnapshot(junesSnapshot());
      setBehaviour("hang", (_z, i) => i >= FRESH);

      const run = await runFor(181_000);
      const result = await run.done;

      // Stopped by its own budget, not by the deadline.
      expect(run.elapsed()).toBe(162_000);
      expect(said(errored)).toMatch(/ENTSO-E stopped at 162s of its 180s budget/);
      expect(said(errored)).not.toMatch(/live fetch failed/);

      // One record per zone: those the snapshot lacks are not dropped.
      expect(Object.keys(result).sort()).toEqual(ZONES.map((z) => z.id).sort());
    });

    it("keeps the zones it fetched before the stop, live and current", async () => {
      writeSnapshot(junesSnapshot());
      setBehaviour("hang", (_z, i) => i >= FRESH);

      const result = await (await runFor(181_000)).done;

      for (const zone of ZONES.filter(isFresh)) {
        const r = result[zone.id];
        expect(r.sourceStatus, zone.id).toBe("live");
        expect(r.lastSuccessAt, zone.id).toBe(INCIDENT.toISOString());
        expect(r.totalTWh, zone.id).not.toBe(LAST_GOOD_TWH); // fetched, not the snapshot's
      }
    });

    it("keeps the other zones' last-good records, labelled by their age", async () => {
      writeSnapshot(junesSnapshot());
      setBehaviour("hang", (_z, i) => i >= FRESH);

      const result = await (await runFor(181_000)).done;

      const stale = ZONES.filter((z) => !isFresh(z) && !isNew(z) && withTechnologies(z));
      expect(stale.length).toBeGreaterThan(20);
      for (const zone of stale) {
        const r = result[zone.id];
        // June is 104 days old: degraded, and still June, not restamped as fresh.
        expect(r.sourceStatus, zone.id).toBe("degraded");
        expect(r.lastSuccessAt, zone.id).toBe(JUNE);
        expect(r.totalTWh, zone.id).toBe(LAST_GOOD_TWH);
      }
    });

    it("labels a last-good record under 24 h old cached, not degraded", async () => {
      const yesterdayEvening = "2026-09-29T02:00:00.000Z"; // 11 h before the run
      writeSnapshot(junesSnapshot(yesterdayEvening));
      setBehaviour("hang", (_z, i) => i >= FRESH);

      const result = await (await runFor(181_000)).done;

      const stale = ZONES.filter((z) => !isFresh(z) && !isNew(z) && withTechnologies(z));
      for (const zone of stale) {
        expect(result[zone.id].sourceStatus, zone.id).toBe("cached");
        expect(result[zone.id].lastSuccessAt, zone.id).toBe(yesterdayEvening);
      }
    });

    it("keeps the zones the snapshot lacks as unpublished markers that say the fetch failed", async () => {
      writeSnapshot(junesSnapshot());
      setBehaviour("hang", (_z, i) => i >= FRESH);

      const result = await (await runFor(181_000)).done;

      const markers = ZONES.filter(isNew);
      expect(markers).toHaveLength(16);
      for (const zone of markers) {
        const r = result[zone.id];
        expect(r, zone.id).toBeDefined();
        expect(r.wasteStatus, zone.id).toBe("unpublished");
        expect(r.totalTWh, zone.id).toBe(0);
        expect(r.generationTotalTWh, zone.id).toBe(0);
        // Never "live": nothing was fetched. Never a claim that ENTSO-E's answer was empty.
        // `degraded`, not `cached`: a marker is not a fresh reading.
        expect(r.sourceStatus, zone.id).toBe("degraded");
        expect(r.sourceNote, zone.id).toMatch(/fetch failed with no last-good cache/);
        expect(r.sourceNote, zone.id).not.toMatch(/empty in-window/);
      }
    });

    it("says of a zone it did not get to that it was not fetched", async () => {
      vi.stubEnv("LOADER_DEADLINE_MS", "60000"); // stops in the first round of 12 requests
      writeSnapshot(junesSnapshot());
      setBehaviour("hang", () => true);

      const result = await (await runFor(61_000)).done;

      const notes = ZONES.filter(isAllowEmpty).map((zone) => result[zone.id].sourceNote ?? "");
      expect(notes.filter((note) => /fetch failed with no last-good cache/.test(note))).toHaveLength(12);
      expect(notes.filter((note) => /not fetched before the loader's time budget ran out/.test(note))).toHaveLength(4);
    });

    it("starts no request after the stop, and leaves none open", async () => {
      writeSnapshot(junesSnapshot());
      setBehaviour("hang", (_z, i) => i >= FRESH);

      const run = await runFor(181_000);
      await run.done;

      const stopAt = run.started + 162_000;
      expect(requests.filter((r) => r.at > stopAt)).toEqual([]);
      // The zones at the end of the list were never reached.
      const reached = new Set(requests.map((r) => key(r.domain, r.psrType)));
      for (const zone of ZONES.filter((z) => !isAllowEmpty(z) && withTechnologies(z)).slice(-10)) {
        for (const t of zone.technologies) expect(reached.has(key(zone.domain, t.psrType)), zone.id).toBe(false);
      }
      // Nothing left waiting on the fake clock: no timer keeps the loader's process alive.
      expect(vi.getTimerCount()).toBe(0);
    });

    it("persists what it returned as the new last-good snapshot, every zone", async () => {
      writeSnapshot(junesSnapshot());
      setBehaviour("hang", (_z, i) => i >= FRESH);

      await (await runFor(181_000)).done;

      const written = JSON.parse(readFileSync(join(root, "data", "snapshots", "last-good", "entsoe.json"), "utf8"));
      expect(Object.keys(written)).toHaveLength(ZONES.length);
    });
  });

  describe("without a stall", () => {
    it("fetches every zone and stops nothing when ENTSO-E answers at once", async () => {
      writeSnapshot(junesSnapshot());

      const run = await runFor(1_000);
      const result = await run.done;

      expect(run.elapsed()).toBe(0);
      expect(requests.length).toBeGreaterThanOrEqual(ZONES.filter(withTechnologies).length);
      for (const zone of ZONES.filter(withTechnologies)) {
        expect(result[zone.id].sourceStatus, zone.id).not.toBe("degraded");
      }
      expect(said(errored)).not.toMatch(/stopped at/);
    });

    it("does not stop a slow run that finishes inside its budget", async () => {
      writeSnapshot(junesSnapshot());
      // Every answer takes 20 s: 60 zones, 12 at a time, five rounds, 100 s.
      setBehaviour("slow:20000", () => true);

      const run = await runFor(181_000);
      const result = await run.done;

      expect(run.elapsed()).toBeGreaterThan(60_000);
      expect(run.elapsed()).toBeLessThan(162_000);
      // The unpublished zones are estimated-tier, which withFallback stamps cached, never live.
      for (const zone of ZONES.filter((z) => withTechnologies(z) && !isUnpublished(z))) {
        expect(result[zone.id].sourceStatus, zone.id).toBe("live");
      }
      for (const zone of ZONES.filter((z) => withTechnologies(z) && isUnpublished(z))) {
        expect(result[zone.id].sourceStatus, zone.id).toBe("cached");
        expect(result[zone.id].generationTotalTWh, zone.id).toBeGreaterThan(0); // fetched, not a marker
      }
      expect(said(errored)).not.toMatch(/stopped at/);
    });

    it("asks again at once after an error, whether or not another zone has answered", async () => {
      writeSnapshot(junesSnapshot());
      const answer = globalThis.fetch;
      const failed = new Set<string>();
      vi.stubGlobal("fetch", (input: string, init?: RequestInit) => {
        if (failed.has(input)) return answer(input, init);
        failed.add(input); // the first request for each zone
        return Promise.resolve(new Response("busy", { status: 503 }));
      });

      const run = await runFor(20_000);
      const result = await run.done;

      expect(run.elapsed()).toBe(5_000); // five rounds of 12 zones, with a pause of 1 s in each
      expect(result["portugal-wind"].sourceStatus).toBe("live");
      expect(said(warned)).not.toMatch(/ failed: /);
    });

    it("waits for an answer that takes longer than a build gives a request, and logs how long it took", async () => {
      writeSnapshot(junesSnapshot());
      setBehaviour("slow:50000", byId("portugal-wind"));

      const run = await runFor(60_000);
      const result = await run.done;

      expect(run.elapsed()).toBe(50_000);
      expect(result["portugal-wind"].sourceStatus).toBe("live");
      expect(result["portugal-wind"].totalTWh).not.toBe(LAST_GOOD_TWH);
      expect(said(warned)).toContain("ENTSO-E answered in 0.0 to 50.0 s per zone, half of them within 0.0 s");
    });

    it("has no stop and no deadline when LOADER_DEADLINE_MS is 0", async () => {
      vi.stubEnv("LOADER_DEADLINE_MS", "0");
      writeSnapshot(junesSnapshot());
      setBehaviour("slow:50000", () => true); // five rounds of 50 s, past a stop at 162 s and the deadline at 180 s

      const run = await runFor(251_000);
      const result = await run.done;

      expect(run.elapsed()).toBe(250_000);
      for (const zone of ZONES.filter((z) => withTechnologies(z) && !isUnpublished(z))) {
        expect(result[zone.id].sourceStatus, zone.id).toBe("live");
      }
      expect(said(errored)).not.toMatch(/stopped at/);
    });
  });

  describe("when ENTSO-E is too slow for the whole list", () => {
    const hoursAgo = (h: number) => new Date(INCIDENT.getTime() - h * 3_600_000).toISOString();

    it("asks first for the zones whose last fetch is longest ago", async () => {
      const zones = ZONES.filter(withTechnologies);
      // The further down the table, the older. One zone has no record, and one the marker of a fetch
      // that failed an hour ago.
      const snapshot = Object.fromEntries(zones.map((z, i) => [z.id, lastGood(z.id, hoursAgo(2 + i))]));
      delete snapshot["finland-solar"];
      snapshot.malta = { ...lastGood("malta", hoursAgo(1)), generationTotalTWh: 0, sourceStatus: "degraded" };
      writeSnapshot(snapshot);

      await (await runFor(1_000)).done;

      const asked = [...new Set(requests.map((r) => zones.find((z) =>
        z.domain === r.domain && z.technologies.some((t) => t.psrType === r.psrType))!.id))];
      const oldestFirst = zones.map((z) => z.id).filter((id) => id !== "finland-solar" && id !== "malta").reverse();
      expect(asked).toEqual(["finland-solar", "malta", ...oldestFirst]);
    });

    it("gets to the zones that answer when 36 others never do", async () => {
      vi.stubEnv("ENTSOE_ZONE_CONCURRENCY", ""); // as in a build
      const zones = ZONES.filter(withTechnologies);
      const silent = zones.slice(0, 36);
      writeSnapshot(Object.fromEntries(zones.map((z) => [z.id, lastGood(z.id, silent.includes(z) ? hoursAgo(100) : hoursAgo(1))])));
      setBehaviour("slow:10000", () => true);
      setBehaviour("hang", byId(...silent.map((z) => z.id)));

      const result = await (await runFor(181_000)).done;

      for (const zone of zones) {
        const fetched = result[zone.id].lastSuccessAt! >= INCIDENT.toISOString();
        expect(fetched, zone.id).toBe(!silent.includes(zone));
      }
    });

    it("gets to every zone in two builds", async () => {
      writeSnapshot(junesSnapshot());
      setBehaviour("slow:50000", () => true); // three rounds of 12 zones before the stop

      const first = await (await runFor(181_000)).done; // also the last-good snapshot of the next build
      const fetchedOf = (result: Record<string, RegionData>) =>
        ZONES.filter((z) => withTechnologies(z) && result[z.id].lastSuccessAt !== JUNE && result[z.id].generationTotalTWh);
      expect(fetchedOf(first)).toHaveLength(36);

      resetFetchDeadlineForTests();
      vi.setSystemTime(new Date(INCIDENT.getTime() + 3 * 3_600_000));
      const second = await (await runFor(181_000)).done;
      expect(fetchedOf(second)).toHaveLength(ZONES.filter(withTechnologies).length);
    });
  });

  describe("a failed request is not an empty answer", () => {
    it.each([
      ["with the build's deadline", "180000"],
      ["without a deadline", "0"],
    ])("retries a zone that failed in the first pass, and serves it live when the retry answers, %s", async (_name, deadline) => {
      vi.stubEnv("LOADER_DEADLINE_MS", deadline);
      // Nov 2026: about six zones a build lost a request to a timeout and went out on June's
      // last-good record, though ENTSO-E answered them a minute later.
      writeSnapshot(junesSnapshot());
      const romaniaWind = key("10YRO-TEL------P", "B19");
      behaviours.set(romaniaWind, "hang");
      // The hang lasts the first pass only, which asks once; the second pass answers.
      const realFetch = globalThis.fetch;
      let attempts = 0;
      vi.stubGlobal("fetch", (input: string | URL | Request, init?: RequestInit) => {
        const params = new URL(String(input)).searchParams;
        if (key(params.get("in_Domain") ?? "", params.get("psrType") ?? "") === romaniaWind && ++attempts > 1) {
          behaviours.set(romaniaWind, "fast");
        }
        return realFetch(input, init);
      });

      const result = await (await runFor(90_000)).done;

      expect(result["romania-wind"].sourceStatus).toBe("live");
      expect(result["romania-wind"].totalTWh).not.toBe(LAST_GOOD_TWH);
      expect(said(warned)).toMatch(/second pass recovered 1 of 1 zones/);
    });

    it("does not retry when no zone answered: an outage or a bad token is not worth a second burst", async () => {
      writeSnapshot(junesSnapshot());
      setBehaviour("http500", () => true);

      await (await runFor(90_000)).done;

      const firstPass = requests.length;
      expect(firstPass).toBeGreaterThan(0);
      expect(said(warned)).not.toMatch(/second pass/);
      expect(said(warned)).not.toMatch(/failed again on retry/);
    });

    it("keeps an allowEmpty zone's last-good record when its requests fail, not an empty one", async () => {
      writeSnapshot({ ...junesSnapshot(), "latvia-wind": lastGood("latvia-wind") });
      setBehaviour("http500", byId("latvia-wind"));

      const result = await (await runFor(60_000)).done;

      expect(result["latvia-wind"].totalTWh).toBe(LAST_GOOD_TWH);
      expect(result["latvia-wind"].generationTotalTWh).toBe(10);
      expect(result["latvia-wind"].sourceStatus).toBe("degraded");
    });

    it("keeps the output of an unpublished zone with a working feed when ENTSO-E answers that it has none", async () => {
      writeSnapshot(junesSnapshot());
      setBehaviour("empty", byId("bulgaria-solar"));

      const { "bulgaria-solar": row } = await (await runFor(60_000)).done;

      expect(row.generationTotalTWh).toBe(10);
      expect(row.sourceStatus).toBe("degraded");
      expect(row.sourceNote).not.toMatch(/empty in-window/);
    });

    it("makes an allowEmpty zone with no last-good record a marker that says the fetch failed", async () => {
      writeSnapshot(junesSnapshot());
      setBehaviour("http500", byId("malta"));

      const result = await (await runFor(60_000)).done;

      expect(result.malta.wasteStatus).toBe("unpublished");
      expect(result.malta.sourceNote).toMatch(/fetch failed with no last-good cache/);
      expect(result.malta.sourceStatus).toBe("degraded");
      expect(result.malta.sourceNote).not.toMatch(/empty in-window/);
    });

    it("keeps the previous build's marker degraded when the zone fails again, however recent", async () => {
      writeSnapshot(junesSnapshot());
      setBehaviour("http500", byId("malta"));
      const marker = (await (await runFor(60_000)).done).malta;
      expect(marker.sourceStatus).toBe("degraded");

      // The next build starts from the snapshot the first one wrote (rolling
      // last-good), with the marker in it, and malta fails again.
      writeSnapshot({ ...junesSnapshot(), malta: marker });
      const result = await (await runFor(60_000)).done;

      expect(result.malta.sourceStatus).toBe("degraded");
    });

    it("still takes ENTSO-E's own 'no data' answer as an empty record, not a failure", async () => {
      writeSnapshot(junesSnapshot());
      setBehaviour("empty", byId("kosovo-wind"));

      const result = await (await runFor(60_000)).done;

      expect(result["kosovo-wind"].wasteStatus).toBe("unpublished");
      expect(result["kosovo-wind"].sourceNote).toMatch(/A75 empty in-window/);
      expect(result["kosovo-wind"].sourceStatus).not.toBe("degraded"); // an answer, not a failure
      expect(said(warned)).not.toMatch(/zone kosovo-wind failed/);
    });

    it.each([
      ["reset", "portugal-wind", "fetch failed (read ECONNRESET)"],
      ["refused", "portugal-wind", "fetch failed (connect ECONNREFUSED ::1:443; connect ECONNREFUSED 192.0.2.1:443)"],
      ["codeOnly", "finland-wind", "fetch failed (ENOTFOUND)"],
      ["noMessage", "romania-wind", "Error"], // still a failure, though its own description is empty
    ] as const)("says why a network request failed (%s), not just that it did", async (how, zone, expected) => {
      writeSnapshot(junesSnapshot());
      setBehaviour(how, byId(zone));

      const result = await (await runFor(60_000)).done;

      expect(said(warned)).toContain(`zone ${zone} failed: ENTSO-E ${zone}: B19 request failed: ${expected}`);
      expect(result[zone].sourceStatus).toBe("degraded"); // and the zone still falls back
    });

    it("never writes the API token into a failure message", async () => {
      writeSnapshot(junesSnapshot());
      setBehaviour("http500", byId("portugal-wind"));

      await (await runFor(60_000)).done;

      const logged = said(warned, errored);
      expect(logged).toMatch(/zone portugal-wind failed: ENTSO-E portugal-wind: B19 request failed: HTTP 500/);
      expect(logged).not.toContain("test-dummy-token");
      expect(logged).toContain("securityToken=[REDACTED]");
    });
  });

  describe("a last-good record from before its zone's rate changed", () => {
    /** `rate` of an output of 1 GW for 10 TWh, with a peak of 2 GW. */
    const atRate = (id: string, rate: number, extra: Partial<RegionData> = {}): RegionData => ({
      ...lastGood(id),
      profile: Array(24).fill(rate),
      latestProfile: Array(24).fill(1.5 * rate),
      totalTWh: 10 * rate,
      peakGW: 2 * rate,
      sourceNote: "The note of that time.",
      generationBasis: "derived-from-generation",
      confidenceTier: "T1a-live-tso",
      uncertaintyLowGW: 2 * rate * 0.85,
      uncertaintyHighGW: 2 * rate * 1.15,
      sourceProvenance: "verified",
      ...extra,
    });
    const earlier = {
      "finland-wind": atRate("finland-wind", 0.05),
      "bulgaria-solar": atRate("bulgaria-solar", 0.02),
      "austria-wind": atRate("austria-wind", 0, {
        wasteStatus: "unpublished", generationBasis: undefined, confidenceTier: "T3-modelled", sourceProvenance: "official-lead",
      }),
    };
    const failing = byId("finland-wind", "bulgaria-solar", "austria-wind");

    it.each([
      ["the zone's request fails", async () => {
        setBehaviour("http500", failing);
        return (await runFor(90_000)).done;
      }],
      ["the snapshot is served whole", async () => {
        vi.stubEnv("ENTSOE_API_TOKEN", "");
        return (await runFor(1_000)).done;
      }],
    ])("gets today's rate, note and tier when %s", async (_when, load) => {
      writeSnapshot({ ...junesSnapshot(), ...earlier });
      const result = await load();

      const finland = result["finland-wind"];
      expect(finland.totalTWh).toBeCloseTo(0.087, 12);
      expect(finland.profile[0]).toBeCloseTo(0.0087, 12);
      expect(finland.latestProfile![0]).toBeCloseTo(1.5 * 0.0087, 12);
      expect(finland.peakGW).toBeCloseTo(2 * 0.0087, 12);
      expect(finland.uncertaintyHighGW).toBeCloseTo(2 * 0.0087 * 1.5, 12);
      expect(finland.sourceNote).toMatch(/^ENTSO-E wind output × 0\.87%\. ACER, /);
      expect(finland.confidenceTier).toBe("T1b-live-domestic-anchored");
      expect([finland.generationTotalTWh, finland.lastSuccessAt, finland.sourceStatus]).toEqual([10, JUNE, "degraded"]);

      const bulgaria = result["bulgaria-solar"];
      expect(bulgaria).toMatchObject({
        totalTWh: 0, peakGW: 0, generationTotalTWh: 10,
        wasteStatus: "unpublished", confidenceTier: "T3-modelled", sourceProvenance: "official-lead",
      });
      expect(bulgaria.generationBasis).toBeUndefined();
      expect(bulgaria.profile).toEqual(Array(24).fill(0));

      // There was no rate to scale a peak from: the average day's highest hour stands in for it.
      const austria = result["austria-wind"];
      expect(austria.totalTWh).toBeCloseTo(0.002, 12);
      expect(austria.peakGW).toBeCloseTo(0.0002, 12);
      expect(austria).toMatchObject({
        latestProfile: null, generationBasis: "derived-from-generation", confidenceTier: "T1b-live-domestic-anchored",
      });
      expect(austria.wasteStatus).toBeUndefined();
    });

    it("is not served for a zone that another loader has now", async () => {
      vi.stubEnv("ENTSOE_API_TOKEN", "");
      writeSnapshot({ ...junesSnapshot(), "netherlands-wind": { ...earlier["finland-wind"], regionId: "netherlands-wind" } });

      expect(await (await runFor(1_000)).done).not.toHaveProperty("netherlands-wind");
    });
  });

  describe("when nothing answers, or nothing can be served", () => {
    it("serves every last-good record and marker when no zone answers, and says so", async () => {
      writeSnapshot(junesSnapshot());
      setBehaviour("http500", () => true);

      const result = await (await runFor(120_000)).done;

      expect(Object.keys(result)).toHaveLength(ZONES.length);
      for (const zone of ZONES.filter((z) => !isNew(z) && withTechnologies(z))) {
        expect(result[zone.id].sourceStatus, zone.id).toBe("degraded");
      }
      for (const zone of ZONES.filter(isNew)) {
        expect(result[zone.id].wasteStatus, zone.id).toBe("unpublished");
        expect(result[zone.id].sourceStatus, zone.id).toBe("degraded");
      }
      expect(said(errored)).toMatch(/ENTSO-E answered no zone/);
    });

    it("serves the snapshot whole, with no request, when the token is missing", async () => {
      vi.stubEnv("ENTSOE_API_TOKEN", "");
      writeSnapshot(junesSnapshot());

      const result = await (await runFor(1_000)).done;

      expect(requests).toEqual([]);
      expect(Object.keys(result)).toHaveLength(Object.keys(junesSnapshot()).length);
      expect(result["portugal-wind"].sourceStatus).toBe("degraded");
    });

    it("still fails the loader when a zone that must have a last-good record has none", async () => {
      const snapshot = junesSnapshot();
      delete snapshot["portugal-solar"];
      writeSnapshot(snapshot);
      setBehaviour("http500", byId("portugal-solar"));

      const run = await runFor(60_000, collectEntsoeZones);

      await expect(run.done).rejects.toThrow(/portugal-solar failed and no cached data available/);
    });
  });
});

describe("the committed last-good snapshot", () => {
  it("has a record for every zone that is not allowEmpty", () => {
    // collectEntsoeZones fails the loader on a zone with no last-good record
    // that is not allowEmpty, and withFallback then serves the snapshot whole,
    // dropping every zone it lacks: the 29 Sep incident again. A new zone needs
    // allowEmpty (its A75 may be empty and its waste is unpublished), or a
    // last-good record, which is a data PR of its own: read "Gate hazard
    // confirmed" in STATUS.md first, because these files feed ci:magnitude-golden.
    const snapshot = JSON.parse(
      readFileSync(join(__dirname, "../../data/snapshots/last-good/entsoe.json"), "utf8"),
    ) as Record<string, RegionData>;
    const missing = ZONES.filter((z) => !isAllowEmpty(z) && !(z.id in snapshot)).map((z) => z.id);
    expect(missing).toEqual([]);
  });
});
