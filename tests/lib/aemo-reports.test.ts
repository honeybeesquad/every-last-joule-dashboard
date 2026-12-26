import { afterEach, describe, expect, it, vi } from "vitest";
import { farmIntervals, measuredOutput, newestReports, readNewestReports, unitSolutionTable } from "../../src/lib/aemo-reports.js";
import { makeZip } from "./make-zip.js";

const HEADER = "I,DISPATCH,UNIT_SOLUTION,6,SETTLEMENTDATE,RUNNO,DUID,INTERVENTION,TOTALCLEARED,AVAILABILITY,SEMIDISPATCHCAP,UIGF";
const row = (time: string, duid: string, run: number, cleared: number, available: number, capped: 0 | 1, forecast: number | "") =>
  `D,DISPATCH,UNIT_SOLUTION,6,"2026/06/24 ${time}",1,${duid},${run},${cleared},${available},${capped},${forecast}`;
const all = () => true;

const zipOf = (csv: string) => makeZip([{ name: "PUBLIC_NEXT_DAY_DISPATCH.CSV", data: csv }]);

const link = (day: string, id: string) =>
  `<A HREF="/Reports/CURRENT/Next_Day_Dispatch/PUBLIC_NEXT_DAY_DISPATCH_${day}_${id}.zip">report</A>`;

afterEach(() => { vi.unstubAllGlobals(); });

describe("AEMO's list of daily reports", () => {
  it("takes the newest days, oldest first, and the later file of a day that was issued twice", () => {
    const listing = [link("20261027", "0000000545200000"), link("20261028", "0000000545504875"), link("20261028", "0000000545441881"), link("20261029", "0000000545600000")].join("\n");
    expect(newestReports(listing, 2)).toEqual([
      "https://nemweb.com.au/Reports/CURRENT/Next_Day_Dispatch/PUBLIC_NEXT_DAY_DISPATCH_20261028_0000000545504875.zip",
      "https://nemweb.com.au/Reports/CURRENT/Next_Day_Dispatch/PUBLIC_NEXT_DAY_DISPATCH_20261029_0000000545600000.zip",
    ]);
    expect(newestReports(listing)).toHaveLength(3);
  });

  it("does not pass a few days for a month", async () => {
    vi.stubGlobal("fetch", async () => new Response(link("20261028", "1") + link("20261029", "2")));
    await expect(readNewestReports((table) => table)).rejects.toThrow("AEMO lists 2 daily dispatch reports");
  });

  it("reads each report once and keeps their order", async () => {
    const days = Array.from({ length: 31 }, (_, i) => `202612${String(i + 1).padStart(2, "0")}`);
    const asked: string[] = [];
    vi.stubGlobal("fetch", async (url: string) => {
      if (!url.endsWith(".zip")) return new Response(days.map((day) => link(day, "1")).join("\n"));
      asked.push(url);
      const day = url.match(/_(\d{8})_/)![1];
      return new Response(new Uint8Array(zipOf(`${HEADER}\nD,${day}\nC,"END OF REPORT",3\n`)));
    });
    const read = await readNewestReports((table) => table.split("\n")[1]);
    expect(read).toEqual(days.slice(1).map((day) => `D,${day}`));
    expect(asked).toHaveLength(30);
  });
});

describe("the table of the farms in a report", () => {
  // Numbers that do not repeat, so that the packed table is longer than the first part.
  const rows = Array.from({ length: 400 }, (_, i) => row("04:05:00", `FARM${i}`, 0, (i * 7919) % 1000, 100, 0, (i * 104729) % 1000));
  const table = [HEADER, ...rows].join("\n");
  const rest = `I,DISPATCH,OFFERTRK,1,SETTLEMENTDATE\n${"D,DISPATCH,OFFERTRK,1\n".repeat(50)}C,"END OF REPORT",452\n`;

  it("is found whole, however little of the report is unpacked at first", () => {
    const zip = zipOf(`C,NEMP.WORLD,NEXT_DAY_DISPATCH\n${table}\n${rest}`);
    expect(unitSolutionTable(zip)).toBe(table);
    expect(unitSolutionTable(zip, 256)).toBe(table);
  });

  it("accepts the table as the last one of the file", () => {
    expect(unitSolutionTable(zipOf(`${table}\nC,"END OF REPORT",402\n`))).toBe(table);
  });

  it("refuses a report that ends within the table, or that has none", () => {
    expect(() => unitSolutionTable(zipOf(table))).toThrow("no whole UNIT_SOLUTION table");
    expect(() => unitSolutionTable(zipOf(rest))).toThrow("no whole UNIT_SOLUTION table");
    expect(() => unitSolutionTable(Buffer.from("<html>Access denied, please try again later</html>"))).toThrow("not a ZIP");
  });
});

describe("the rows of the table", () => {
  const read = (...rows: string[]) => farmIntervals([HEADER, ...rows].join("\n"), all);

  it("gives output and cut, and a cut only where AEMO capped the farm", () => {
    expect(read(row("04:05:00", "A", 0, 50, 120, 1, 150), row("04:05:00", "B", 0, 50, 120, 0, 150))).toMatchObject([
      { duid: "A", utcTimestamp: "2026-06-23T18:00:00.000Z", outputMw: 50, cutMw: 100 },
      { duid: "B", utcTimestamp: "2026-06-23T18:00:00.000Z", outputMw: 50, cutMw: 0 },
    ]);
  });

  it("falls back on the availability where there is no forecast", () => {
    expect(read(row("04:05:00", "A", 0, 50, 120, 1, ""))[0].cutMw).toBe(70);
  });

  it("follows the second run where AEMO intervened, whichever comes first", () => {
    const market = row("04:05:00", "A", 0, 50, 120, 1, 150);
    const followed = row("04:05:00", "A", 1, 30, 120, 1, 150);
    for (const order of [[market, followed], [followed, market]]) {
      const intervals = read(...order);
      expect(intervals).toHaveLength(1);
      expect(intervals[0]).toMatchObject({ outputMw: 30, cutMw: 120 });
    }
  });

  it("leaves out the farms that nobody asks for", () => {
    const table = [HEADER, row("04:05:00", "A", 0, 50, 120, 1, 150), row("04:05:00", "B", 0, 50, 120, 1, 150)].join("\n");
    expect(farmIntervals(table, (duid) => duid === "B").map(({ duid }) => duid)).toEqual(["B"]);
  });

  it("throws when a column or the line with their names is missing, instead of reading zeros", () => {
    const line = row("04:05:00", "A", 0, 50, 120, 1, 150);
    expect(() => farmIntervals(line, all)).toThrow("without the I line");
    expect(() => farmIntervals([HEADER.replace("SEMIDISPATCHCAP", "CAP"), line].join("\n"), all)).toThrow("no column SEMIDISPATCHCAP");
  });
});

describe("the output of a row", () => {
  it("is the energy over all intervals, with its share marked as an observation", () => {
    const points = [
      { utcTimestamp: "2026-06-23T18:00:00.000Z", mw: 120, intervalHours: 5 / 60 },
      { utcTimestamp: "2026-06-23T18:05:00.000Z", mw: 60, intervalHours: 5 / 60 },
    ];
    const output = measuredOutput(points);
    expect(output.generationTotalTWh! * 1e6).toBeCloseTo(15, 9);
    expect(output.generationProfile![18] * 1000).toBeCloseTo(90, 9);
    expect(output.generationBasis).toBe("measured-independent");
  });

  it("is left out where the farms made nothing", () => {
    expect(measuredOutput([])).toEqual({});
    expect(measuredOutput([{ utcTimestamp: "2026-06-23T18:00:00.000Z", mw: 0 }])).toEqual({});
  });
});
