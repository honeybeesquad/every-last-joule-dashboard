import { describe, it, expect, beforeAll } from "vitest";
import { readFileSync } from "fs";
import { join, dirname } from "path";
import { fileURLToPath } from "url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const csv = readFileSync(
  join(__dirname, "../fixtures/ons-brazil-2026-03.csv"),
  "utf8"
);

let parseOnsCurtailmentCsv: any;

/**
 * `days` days of half hours ending 23:30 on 23 December in Brasília. `mw` gives
 * a plant's cut and output in a half hour, or null when it has no row there.
 * `first` is ONS's first estimate of a cut for which it has no final figure.
 */
type Plant = [state: string, mw: (halfHour: number, daysAgo: number) => { cut?: number; first?: number; output: number | "" } | null];
function onsFile(days: number, plants: Plant[]): string {
  const newest = Date.UTC(2026, 11, 23, 23, 30);
  const rows: string[] = [];
  for (let ago = days * 48 - 1; ago >= 0; ago--) {
    const time = new Date(newest - ago * 1_800_000).toISOString().slice(0, 19).replace("T", " ");
    for (const [state, mw] of plants) {
      const row = mw(47 - (ago % 48), Math.floor(ago / 48));
      if (!row) continue;
      const limited = row.cut !== undefined || row.first !== undefined;
      rows.push(`${state};${time};${row.output};${limited ? 50 : ""};999;${row.first ?? (limited ? 900 : "")};${row.cut ?? ""};ENE`);
    }
  }
  return ["id_estado;din_instante;val_geracao;val_geracaolimitada;val_geracaoreferencia;val_geracaonaorealizadaapurada;val_geracaonaorealizadaapuradafinal;cod_razaorestricao", ...rows].join("\n");
}

describe("buildBrazilRegions", () => {
  const now = new Date("2026-12-24T21:00:00Z");
  const build = async (csvText: string, at = now, lastGood = {}) => {
    const { buildBrazilRegions, parseOnsCurtailmentCsvDetailed } = await import("../../src/data/brazil-ne.json.js");
    return buildBrazilRegions("wind", [parseOnsCurtailmentCsvDetailed(csvText)], at, lastGood) as Record<string, any>;
  };
  const steady: Plant = ["RN", () => ({ output: 300 })];

  it("averages over every half hour, so the hourly shape adds up to the total", async () => {
    // Cut by 200 MW from 06:00 to 12:00 on every third day only.
    const rn: Plant = ["RN", (h, daysAgo) => ({
      output: 300,
      ...(daysAgo % 3 === 0 && h >= 12 && h < 24 && { cut: 200 }),
    })];
    const region = (await build(onsFile(33, [rn])))["brazil-rn-wind"];
    // 10 days × 6 h × 200 MW, over the last 30 of the 33 days.
    expect(region.totalTWh).toBeCloseTo(0.012, 9);
    // 06:00 to 12:00 in Brasília is 09:00 to 15:00 UTC, and a third of 200 MW.
    expect(region.profile[9]).toBeCloseTo(0.2 / 3, 9);
    expect(region.profile[15]).toBe(0);
    const { checkWindow } = await import("../../scripts/lib/window-ratio.js");
    expect(checkWindow(region)).toEqual({ status: "ok", days: expect.closeTo(30, 6) });
    expect(region).toMatchObject({ wasteStatus: "measured", sourceStatus: "live", lastUpdated: "2026-12-24T02:30:00.000Z" });
  });

  it("carries what the same plants generated, so the share lost is measured", async () => {
    const { curtailmentShare } = await import("../../src/lib/generation-share.js");
    const region = (await build(onsFile(30, [["RN", () => ({ output: 300, cut: 60 })]])))["brazil-rn-wind"];
    expect(region.generationTotalTWh).toBeCloseTo(0.216, 9);
    expect(curtailmentShare(region)).toBeCloseTo(60 / 360, 9);
  });

  it("says how much of a cut rests on ONS's first estimate", async () => {
    const note = async (plant: Plant) => (await build(onsFile(30, [plant])))["brazil-rn-wind"].sourceNote;
    expect(await note(["RN", () => ({ output: 300, cut: 60 })])).toBe(
      "ONS Brazil direct constrained-off wind curtailment (RN; ONS's final figure for the output lost in half-hours with a limit; reasons ENE 100%)",
    );
    // The last three of 30 days have no final figure yet.
    expect(await note(["RN", (_, daysAgo) => ({ output: 300, ...(daysAgo < 3 ? { first: 60 } : { cut: 60 }) })]))
      .toContain("; 10% of it by ONS's first estimate, because the file has no final figure for it; reasons");
  });

  it("leaves the output out when the file has a blank in it", async () => {
    const rn: Plant = ["RN", (h, daysAgo) => ({ output: h === 5 && daysAgo === 2 ? "" : 300, cut: 60 })];
    const region = (await build(onsFile(30, [rn])))["brazil-rn-wind"];
    expect(region.totalTWh).toBeCloseTo(0.0432, 9);
    expect(region.generationTotalTWh).toBeUndefined();
  });

  it("counts the days before a state's first plant joined the file", async () => {
    const newcomer: Plant = ["GO", (_, daysAgo) => (daysAgo < 6 ? { output: 100, cut: 50 } : null)];
    const region = (await build(onsFile(30, [steady, newcomer])))["brazil-go-wind"];
    // 6 days × 24 h × 50 MW, averaged over 30 days.
    expect(region.totalTWh).toBeCloseTo(0.0072, 9);
    expect(region.profile[12]).toBeCloseTo(0.01, 9);
  });

  describe("when a state's rows stop for some days and come back", () => {
    const cutOff = (days: number): Plant =>
      ["RS", (_, daysAgo) => (daysAgo >= 5 && daysAgo < 5 + days ? null : { output: 100, cut: 50 })];

    it("leaves a short gap out of the average and the total", async () => {
      const region = (await build(onsFile(33, [steady, cutOff(2)])))["brazil-rs-wind"];
      expect(region.profile[12]).toBeCloseTo(0.05, 9);
      expect(region.totalTWh).toBeCloseTo((28 * 24 * 50) / 1e6, 9);
      expect(region.generationTotalTWh).toBeCloseTo((28 * 24 * 100) / 1e6, 9);
      expect(region.sourceStatus).toBe("live");
    });

    it("keeps the state's last good record over a long one, and the other states live", async () => {
      const file = onsFile(33, [steady, cutOff(15)]);
      const previous = (await build(onsFile(33, [steady, cutOff(0)])))["brazil-rs-wind"];
      const regions = await build(file, now, { "brazil-rs-wind": previous });
      expect(regions["brazil-rs-wind"]).toEqual({ ...previous, sourceStatus: "cached" });
      expect(regions["brazil-rn-wind"].sourceStatus).toBe("live");
      await expect(build(file)).rejects.toThrow("brazil-rs-wind has 360 hours in 30 days, needs 660, and has no last-good record");
    });
  });

  it("gives a state without a plant in the file a zero that says why", async () => {
    const regions = await build(onsFile(30, [steady]));
    expect(Object.keys(regions)).toHaveLength(14);
    expect(regions["brazil-mt-wind"]).toMatchObject({
      totalTWh: 0, sourceStatus: "live", lastUpdated: "2026-12-24T02:30:00.000Z",
      sourceNote: expect.stringContaining("lists no wind plant here (MT)"),
    });
    expect(regions["brazil-mt-wind"].wasteStatus).toBeUndefined();
    // A plant that was never cut is a finding instead.
    expect(regions["brazil-rn-wind"]).toMatchObject({ totalTWh: 0, wasteStatus: "measured-zero" });
  });

  it("keeps the last good record of a state that had plants and is gone from the files", async () => {
    const uncut = (await build(onsFile(30, [steady])))["brazil-rn-wind"];
    const regions = await build(onsFile(30, [["CE", () => ({ output: 300 })]]), now, { "brazil-rn-wind": uncut });
    expect(regions["brazil-rn-wind"]).toEqual({ ...uncut, sourceStatus: "cached" });
    expect(regions["brazil-ce-wind"].sourceStatus).toBe("live");
  });

  it("stops, so the last good snapshot is served, when the files hold too few days", async () => {
    await expect(build(onsFile(20, [steady]))).rejects.toThrow(/480 hours of data in 30 days/);
    await expect(build("")).rejects.toThrow(/0 hours of data/);
  });

  it("does not call the figures live once ONS is more than three days late", async () => {
    const regions = await build(onsFile(30, [steady]), new Date("2026-12-28T00:00:00Z"));
    expect(regions["brazil-rn-wind"].sourceStatus).toBe("degraded");
    expect(regions["brazil-mt-wind"].sourceStatus).toBe("degraded");
  });
});

describe("brazil-ne parser", () => {
  beforeAll(async () => {
    const module = await import("../../src/data/brazil-ne.json.js");
    parseOnsCurtailmentCsv = module.parseOnsCurtailmentCsv;
  });

  it("parses the March 2026 CSV into clustered regional point series", () => {
    const points = parseOnsCurtailmentCsv(csv);
    expect(points["brazil-rn"].length).toBeGreaterThan(100);
  });

  it("keeps unique timestamps within each regional cluster", () => {
    const points = parseOnsCurtailmentCsv(csv);
    for (const regionPoints of Object.values(points) as Array<Array<any>>) {
      const ts = new Set(regionPoints.map((p: any) => p.utcTimestamp));
      expect(ts.size).toBe(regionPoints.length);
    }
  });

  it("emits UTC ISO timestamps ending in Z", () => {
    const points = parseOnsCurtailmentCsv(csv);
    for (const p of points["brazil-rn"].slice(0, 10)) {
      expect(p.utcTimestamp).toMatch(/Z$/);
    }
  });

  it("all MW values non-negative", () => {
    const points = parseOnsCurtailmentCsv(csv);
    for (const regionPoints of Object.values(points) as Array<Array<any>>) {
      for (const p of regionPoints) expect(p.mw).toBeGreaterThanOrEqual(0);
    }
  });

  const HEADER =
    "id_subsistema;nom_subsistema;id_estado;nom_estado;nom_usina;id_ons;ceg;din_instante;val_geracao;val_geracaolimitada;val_disponibilidade;val_geracaoreferencia;val_geracaoreferenciafinal;cod_razaorestricao;cod_origemrestricao;dsc_restricao";

  it("counts an unconstrained row (blank val_geracaolimitada) as no cut, and a constrained one as reference minus verified generation in a file without ONS's own figures", () => {
    const sample = [
      HEADER,
      "N;NORTE;MA;MARANHAO;PLANT A;A;-;2026-03-01 00:00:00;12.757;;389.1;20.721;;;;",
      "N;NORTE;MA;MARANHAO;PLANT B;B;-;2026-03-01 00:00:00;1.2;1.5;386.265;3;;ENE;SIS;",
    ].join("\n");
    const points = parseOnsCurtailmentCsv(sample);
    // Plant A has no cap → nothing cut. Plant B: ref(3) − verified generation(1.2) = 1.8 MW —
    // NOT ref − cap (1.5): ONS defines frustrated generation against what was actually
    // generated, and the cap does not bind in most constrained intervals.
    // ONS feed is half-hourly, so each point carries intervalHours: 0.5.
    expect(points["brazil-maranhao"]).toEqual([
      { utcTimestamp: "2026-03-01T03:00:00.000Z", mw: 1.8, intervalHours: 0.5 },
    ]);
  });

  it("clamps to zero when verified generation exceeds the reference", () => {
    const sample = [
      HEADER,
      "N;NORTE;MA;MARANHAO;PLANT B;B;-;2026-03-01 00:00:00;7.593;1.5;386.265;3;;ENE;SIS;",
    ].join("\n");
    expect(parseOnsCurtailmentCsv(sample)["brazil-maranhao"]).toEqual([
      { utcTimestamp: "2026-03-01T03:00:00.000Z", mw: 0, intervalHours: 0.5 },
    ]);
  });

  /** The columns that ONS added in 2026, which stand after the reason for the limit. */
  const HEADER_2026 = `${HEADER};id_pontoconexao;nom_pontoconexao;nom_agenteoperador;val_geracaonaorealizadaapurada;val_geracaonaorealizadaapuradafinal;num_minutos_rel;num_minutos_cnf;num_minutos_ene;num_minutos_restricao`;

  /** A row of such a file with a limit, by the reason for it and ONS's final figure. The first estimate is 1.7. */
  const rowWithReason = (time: string, reason: string, final: number) =>
    `N;NORTE;MA;MARANHAO;PLANT B;B;-;2026-09-01 ${time}:00;1.2;1.5;2.2;3;2.2;CNF;LOC;${reason};X;Y;Z;1.7;${final};0;30;0;30`;

  it("takes ONS's final figure, and its first estimate only where the final one is blank", async () => {
    const { parseOnsCurtailmentCsvDetailed } = await import("../../src/data/brazil-ne.json.js");
    // Reference less output is 1.8 in every row.
    const row = (time: string, first: string, final: string) =>
      `N;NORTE;MA;MARANHAO;PLANT B;B;-;2026-09-01 ${time}:00;1.2;1.5;2.2;3;;ENE;SIS;;X;Y;Z;${first};${final};0;0;30;30`;
    const parsed = parseOnsCurtailmentCsvDetailed(
      [HEADER_2026, row("00:00", "1.7", "1"), row("00:30", "1.7", "0"), row("01:00", "1.7", ""), row("01:30", "", "")].join("\n"),
    );
    expect(parsed.points["brazil-maranhao"].map((p: any) => p.mw)).toEqual([1, 0, 1.7, 1.8]);
    expect(parsed.firstEstimates["brazil-maranhao"].map((p: any) => p.mw)).toEqual([0, 0, 1.7, 1.8]);
  });

  it("reads ONS's figures after a reason with a semicolon, or one that runs over two lines", () => {
    const sample = [
      HEADER_2026,
      rowWithReason("00:00", '"SB 500 kV (05B1)\ne DJ 500 kV; 15E2"', 1), // as in the file for November 2026
      rowWithReason("00:30", '"Line 1\r\nline 2"', 2),
      rowWithReason("01:00", '"The ""north"" line;\nlimit"', 3),
      rowWithReason("01:30", "Controle", 4),
    ].join("\n");
    expect(parseOnsCurtailmentCsv(sample)["brazil-maranhao"].map((p: any) => p.mw)).toEqual([1, 2, 3, 4]);
  });

  it("keeps every row where a reason has a quote of its own", () => {
    const times = ["00:00", "00:30", "01:00", "01:30", "02:00", "02:30", "03:00", "03:30"];
    const reasons = ['5" busbar', '5" busbar', 'busbar 5"', '"North" line', '"Line 5', 'busbar 5"', '"Line 5', '"Line 1\nline 2"'];
    const sample = [HEADER_2026, ...times.map((time, i) => rowWithReason(time, reasons[i], i + 1))].join("\n");
    expect(parseOnsCurtailmentCsv(sample)["brazil-maranhao"]).toEqual(
      times.map((time, i) => ({ utcTimestamp: `2026-09-01T0${3 + Math.floor(i / 2)}:${time.slice(3)}:00.000Z`, mw: i + 1, intervalHours: 0.5 })),
    );
  });

  it("does not take a neighbouring column for ONS's figure when a row has a field too many", async () => {
    const { parseOnsCurtailmentCsvDetailed } = await import("../../src/data/brazil-ne.json.js");
    const parsed = parseOnsCurtailmentCsvDetailed([HEADER_2026, rowWithReason("00:00", "one; two", 1)].join("\n"));
    // Reference less output, which stand before the reason.
    expect(parsed.points["brazil-maranhao"][0].mw).toBe(1.8);
    expect(parsed.firstEstimates["brazil-maranhao"][0].mw).toBe(1.8);
  });

  it("works out the first estimate for a file from before 2026, whose val_geracaoreferenciafinal was for REL intervals only", () => {
    const sample = [
      HEADER,
      "N;NORTE;MA;MARANHAO;PLANT B;B;-;2026-03-01 00:00:00;1.2;1.5;386.265;3;99;REL;LOC;",
    ].join("\n");
    expect(parseOnsCurtailmentCsv(sample)["brazil-maranhao"][0].mw).toBe(1.8);
  });

  it("splits curtailed energy by ONS reason code", async () => {
    const { parseOnsCurtailmentCsvDetailed, reasonShares } = await import("../../src/data/brazil-ne.json.js");
    const sample = [
      HEADER,
      "NE;NORDESTE;BA;BAHIA;PLANT 1;A;-;2026-03-01 00:00:00;0;0;100;6;;ENE;SIS;",
      "NE;NORDESTE;BA;BAHIA;PLANT 2;B;-;2026-03-01 00:00:00;0;0;100;3;;CNF;SIS;",
      "NE;NORDESTE;BA;BAHIA;PLANT 3;C;-;2026-03-01 00:30:00;0;0;100;1;;REL;LOC;",
    ].join("\n");
    const parsed = parseOnsCurtailmentCsvDetailed(sample);
    expect(parsed.points["brazil-bahia"].map((p: any) => p.mw)).toEqual([9, 1]);
    expect(parsed.reasons["brazil-bahia"]).toEqual([
      { utcTimestamp: "2026-03-01T03:00:00.000Z", mwByReason: { ENE: 6, CNF: 3, REL: 0, PAR: 0 } },
      { utcTimestamp: "2026-03-01T03:30:00.000Z", mwByReason: { ENE: 0, CNF: 0, REL: 1, PAR: 0 } },
    ]);
    expect(reasonShares(parsed.reasons["brazil-bahia"])).toEqual({ ENE: 0.6, CNF: 0.3, REL: 0.1 });
    expect(reasonShares([])).toEqual({});
  });

  it("breaks out Paraiba and Maranhao from the residual ONS bucket", () => {
    const sample = [
      HEADER,
      "NE;NORDESTE;PB;PARAIBA;PLANT PB;A;-;2026-03-01 00:00:00;2.5;2.5;389.1;5;;;;",
      "N;NORTE;MA;MARANHAO;PLANT MA;B;-;2026-03-01 00:00:00;1.5;1.5;386.265;3;;;;",
      "S;SUL;SC;SANTA CATARINA;PLANT SC;C;-;2026-03-01 00:00:00;0.5;0.5;100;1;;;;",
    ].join("\n");
    const points = parseOnsCurtailmentCsv(sample);
    // curtailment = ref − verified generation: PB=2.5, MA=1.5, SC(→other)=0.5; half-hourly interval.
    expect(points["brazil-paraiba"]).toEqual([{ utcTimestamp: "2026-03-01T03:00:00.000Z", mw: 2.5, intervalHours: 0.5 }]);
    expect(points["brazil-maranhao"]).toEqual([{ utcTimestamp: "2026-03-01T03:00:00.000Z", mw: 1.5, intervalHours: 0.5 }]);
    expect(points["brazil-other"]).toEqual([{ utcTimestamp: "2026-03-01T03:00:00.000Z", mw: 0.5, intervalHours: 0.5 }]);
  });

  it("tags every point with intervalHours 0.5 (ONS half-hourly cadence)", () => {
    const points = parseOnsCurtailmentCsv(csv);
    for (const regionPoints of Object.values(points) as Array<Array<any>>) {
      for (const p of regionPoints) expect(p.intervalHours).toBe(0.5);
    }
  });

  it("counts half-hourly energy at 0.5h, not 1h (regression: totalTWh 2x overcount)", async () => {
    const { totalTWh30d } = await import("../../src/lib/profile.js");
    // Two consecutive half-hour points of 100 MW = 100 MWh, NOT 200 MWh.
    const sample = [
      "id_subsistema;nom_subsistema;id_estado;nom_estado;nom_usina;id_ons;ceg;din_instante;val_geracao;val_geracaolimitada;val_disponibilidade;val_geracaoreferencia;val_geracaoreferenciafinal;cod_razaorestricao;cod_origemrestricao;dsc_restricao",
      "NE;NORDESTE;RN;RIO GRANDE DO NORTE;PLANT;X;-;2026-03-01 00:00:00;0;0;500;100;;;;",
      "NE;NORDESTE;RN;RIO GRANDE DO NORTE;PLANT;X;-;2026-03-01 00:30:00;0;0;500;100;;;;",
    ].join("\n");
    const points = parseOnsCurtailmentCsv(sample)["brazil-rn"];
    expect(points).toHaveLength(2);
    // 100 MW × 0.5h × 2 = 100 MWh = 1e-4 TWh. Pre-fix (1h default) gave 2e-4.
    expect(totalTWh30d(points)).toBeCloseTo(1e-4, 12);
  });

  it("timestamps are chronological within each cluster", () => {
    const points = parseOnsCurtailmentCsv(csv);
    for (const regionPoints of Object.values(points) as Array<Array<any>>) {
      for (let i = 1; i < regionPoints.length; i++) {
        expect(new Date(regionPoints[i].utcTimestamp).getTime()).toBeGreaterThanOrEqual(
          new Date(regionPoints[i - 1].utcTimestamp).getTime()
        );
      }
    }
  });
});
