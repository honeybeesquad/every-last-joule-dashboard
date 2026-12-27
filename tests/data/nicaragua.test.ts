import { describe, expect, it } from "vitest";

import {
  buildNicaraguaRegion,
  completeDays,
  CSV_HEADER,
  mergeCaptures,
  parseCndcSolar,
  parseCsv,
  toCsv,
  type CapturedHour,
} from "../../src/data/nicaragua.json";
import { captureDue, saveEvening } from "../../scripts/capture/nicaragua-cndc";

const AT = "2026-11-19T05:40:00.000Z";

/** A CNDC response for one day: SOLAR plus another type, hours 0..lastHour. */
function payload(day: string, lastHour: number, solar: (h: number) => number = (h) => (h >= 6 && h <= 17 ? 20 : 0)) {
  const rows = [];
  for (let h = 0; h <= lastHour; h++) {
    const fecha_hora = `${day} ${String(h).padStart(2, "0")}:00:00`;
    rows.push({ orden: "0", fecha_hora, tipo: "SOLAR", valor: String(solar(h)), renovable: "1" });
    rows.push({ orden: "1", fecha_hora, tipo: "EOLICA", valor: "150", renovable: "1" });
  }
  return { GeneracionTipo: rows, DemandaProgramada: [], DemandaReal: [] };
}

/** `n` complete captured days ending on 2026-11-30, 24 hours each. */
function capturedDays(n: number): CapturedHour[] {
  return Array.from({ length: n }, (_, i) => {
    const day = `2026-11-${String(30 - n + 1 + i).padStart(2, "0")}`;
    return parseCndcSolar(payload(day, 23), AT);
  }).flat();
}

describe("nicaragua: parseCndcSolar", () => {
  it("keeps only SOLAR rows, one per hour", () => {
    const rows = parseCndcSolar(payload("2026-11-18", 23), AT);
    expect(rows).toHaveLength(24);
    expect(rows[12]).toEqual({ dateLocal: "2026-11-18", hourLocal: 12, solarMw: 20, capturedAt: AT });
  });

  it("skips a null value as missing", () => {
    const p = payload("2026-11-18", 23);
    p.GeneracionTipo[24].valor = null as unknown as string; // hour 12 SOLAR
    expect(parseCndcSolar(p, AT).map((r) => r.hourLocal)).not.toContain(12);
  });

  it("throws on implausible, negative, duplicate or mixed-date rows", () => {
    expect(() => parseCndcSolar(payload("2026-11-18", 23, () => 900), AT)).toThrow(/ceiling/);
    expect(() => parseCndcSolar(payload("2026-11-18", 23, () => -1), AT)).toThrow(/bad SOLAR value/);
    const dup = payload("2026-11-18", 2);
    dup.GeneracionTipo.push({ ...dup.GeneracionTipo[0] });
    expect(() => parseCndcSolar(dup, AT)).toThrow(/duplicate/);
    const mixed = payload("2026-11-18", 1);
    mixed.GeneracionTipo.push(...payload("2026-11-19", 0).GeneracionTipo);
    expect(() => parseCndcSolar(mixed, AT)).toThrow(/spans/);
    expect(() => parseCndcSolar({}, AT)).toThrow(/not an array/);
  });
});

describe("nicaragua: CSV round trip and merge", () => {
  it("round-trips through the CSV", () => {
    const rows = parseCndcSolar(payload("2026-11-18", 5), AT);
    expect(parseCsv(toCsv(rows))).toEqual(rows);
    expect(toCsv([])).toBe(CSV_HEADER + "\n");
  });

  it("rejects a CSV with the wrong header or a bad row", () => {
    expect(() => parseCsv("a,b,c\n")).toThrow(/header/);
    expect(() => parseCsv(`${CSV_HEADER}\n2026-11-18,25,1,${AT}\n`)).toThrow(/bad CSV row/);
  });

  it("lets a later capture of the same hour replace an earlier one", () => {
    const early = parseCndcSolar(payload("2026-11-18", 14, () => 5), "2026-11-18T20:00:00.000Z");
    const late = parseCndcSolar(payload("2026-11-18", 23, () => 7), AT);
    const merged = mergeCaptures(early, late);
    expect(merged).toHaveLength(24);
    expect(merged.every((r) => r.solarMw === 7)).toBe(true);
    // An older capture never overwrites a newer one.
    expect(mergeCaptures(late, early).every((r) => r.solarMw === 7)).toBe(true);
  });
});

describe("nicaragua: completeDays", () => {
  it("needs local hours 00–18 and fills 19–23 with zero", () => {
    const partial = parseCndcSolar(payload("2026-11-18", 18), AT);
    const { days, points } = completeDays(partial);
    expect(days).toEqual(["2026-11-18"]);
    expect(points).toHaveLength(24);
    expect(points[0].utcTimestamp).toBe("2026-11-18T06:00:00.000Z");
    expect(points[23].mw).toBe(0);
  });

  it("drops a day missing a daylight hour", () => {
    expect(completeDays(parseCndcSolar(payload("2026-11-18", 17), AT)).days).toEqual([]);
  });

  it("keeps the latest 14 complete days", () => {
    expect(completeDays(capturedDays(20)).days).toHaveLength(14);
    expect(completeDays(capturedDays(20)).days.at(-1)).toBe("2026-11-30");
  });
});

describe("nicaragua: buildNicaraguaRegion", () => {
  it("serves an empty unpublished record until seven days are captured", () => {
    const r = buildNicaraguaRegion(capturedDays(3), new Date("2026-12-01T12:00:00Z"));
    expect(r.wasteStatus).toBe("unpublished");
    expect(r.generationTotalTWh).toBe(0);
    expect(r.sourceStatus).toBe("degraded");
    expect(r.sourceNote).toMatch(/3 complete day\(s\) so far, 7 needed/);
  });

  it("emits generation once seven days are captured", () => {
    const r = buildNicaraguaRegion(capturedDays(7), new Date("2026-12-01T12:00:00Z"));
    expect(r.wasteStatus).toBe("unpublished");
    expect(r.totalTWh).toBe(0);
    // 12 daylight hours × 20 MW = 240 MWh/day × 30 = 7.2 GWh.
    expect(r.generationTotalTWh).toBeCloseTo(0.0072, 9);
    expect(r.sourceStatus).toBe("live");
    expect(r.sourceNote).toContain("2026-11-24 → 2026-11-30");
  });

  it("takes 30 times the mean day, however far apart the days are", () => {
    const rows = [...parseCndcSolar(payload("2026-11-01", 18), AT), ...capturedDays(6)];
    expect(buildNicaraguaRegion(rows, new Date("2026-12-01T12:00:00Z")).generationTotalTWh).toBeCloseTo(0.0072, 9);
  });

  it("does not count a day from more than 30 days before the newest one", () => {
    const rows = [...parseCndcSolar(payload("2026-10-31", 18), AT), ...capturedDays(6)];
    expect(buildNicaraguaRegion(rows, new Date("2026-12-01T12:00:00Z")).sourceNote).toContain("6 complete day(s) so far");
  });

  it("marks the series degraded once the capture stops", () => {
    expect(buildNicaraguaRegion(capturedDays(7), new Date("2026-12-10T12:00:00Z")).sourceStatus).toBe("degraded");
  });
});

describe("nicaragua: captureDue", () => {
  const due = (utc: string, kept: CapturedHour[]) => captureDue(new Date(utc), kept);
  const firstOfDecember = (lastHour: number) => parseCndcSolar(payload("2026-12-01", lastHour), AT);

  it("begins at 18:00 in Nicaragua and ends at midnight", () => {
    expect(due("2026-12-01T23:59:59Z", [])).toBe(false);
    expect(due("2026-12-02T00:00:00Z", [])).toBe(true);
    expect(due("2026-12-02T05:59:59Z", [])).toBe(true);
    expect(due("2026-12-02T06:00:00Z", [])).toBe(false);
  });

  it("ends once every daylight hour of that day is saved", () => {
    const evening = "2026-12-02T03:00:00Z"; // 21:00 on 1 December
    expect(due(evening, capturedDays(14))).toBe(true);
    expect(due(evening, firstOfDecember(17))).toBe(true);
    expect(due(evening, firstOfDecember(18).filter((r) => r.hourLocal !== 12))).toBe(true);
    expect(due(evening, firstOfDecember(18))).toBe(false);
  });
});

describe("nicaragua: saveEvening", () => {
  const NO_ROWS = { GeneracionTipo: [] };

  /** Runs it from a made-up time on; each answer is a last hour, a whole response, or "down". */
  async function evening(startUtc: string, answers: (number | "down" | object)[], csvTexts = [""]) {
    let time = Date.parse(startUtc);
    let tries = 0;
    const result = await saveEvening(
      csvTexts,
      async () => {
        const answer = answers[Math.min(tries++, answers.length - 1)];
        if (answer === "down") throw new Error("down");
        return typeof answer === "number" ? payload("2026-12-01", answer) : answer;
      },
      { clock: () => new Date(time), pause: async (ms) => void (time += ms) },
    ).then((saved) => saved && (saved.whole ? completeDays(parseCsv(saved.csv)).days : parseCsv(saved.csv).length), String);
    return { result, tries };
  }

  it("asks nothing outside the evening", async () => {
    expect(await evening("2026-12-01T12:00:00Z", ["down"])).toEqual({ result: null, tries: 0 });
  });

  it("asks again when the operator's site is down or has no row for 18:00 yet", async () => {
    expect(await evening("2026-12-02T00:03:00Z", ["down", 17, 18])).toEqual({ result: ["2026-12-01"], tries: 3 });
  });

  it("adds the day to the committed file and a pending branch copy", async () => {
    const days = ["2026-11-29", "2026-11-30"].map((day) => toCsv(parseCndcSolar(payload(day, 23), AT)));
    expect((await evening("2026-12-02T00:03:00Z", [18], days)).result).toEqual(["2026-11-29", "2026-11-30", "2026-12-01"]);
  });

  it("fails after six tries without an answer", async () => {
    expect(await evening("2026-12-02T01:00:00Z", ["down"])).toEqual({ result: "Error: down", tries: 6 });
    expect((await evening("2026-12-02T01:00:00Z", [NO_ROWS])).result).toContain("not whole");
  });

  it("keeps the hours it got when the day does not become whole", async () => {
    expect(await evening("2026-12-02T00:03:00Z", [17, "down"])).toEqual({ result: 18, tries: 6 });
  });

  it("stops at midnight", async () => {
    // 23:35 on 1 December: tries at 23:35, 23:45 and 23:55.
    expect(await evening("2026-12-02T05:35:00Z", ["down"])).toEqual({ result: "Error: down", tries: 3 });
    // Asked before midnight and answered after it: an hour of the next day.
    expect(await evening("2026-12-02T05:55:00Z", [payload("2026-12-02", 0)])).toEqual({ result: 1, tries: 1 });
  });
});
