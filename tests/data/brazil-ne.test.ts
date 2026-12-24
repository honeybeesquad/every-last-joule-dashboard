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

describe("brazil-ne monthly files", () => {
  it("reads each file once on the 31st (regression: 31 October 2026 showed twice the curtailment)", async () => {
    const { onsMonthlyUrls } = await import("../../src/data/brazil-ne.json.js");
    expect(onsMonthlyUrls("ONS_", new Date("2026-12-31T12:00:00Z"))).toEqual(["ONS_2026_12.csv"]);
    expect(onsMonthlyUrls("ONS_", new Date("2026-12-24T12:00:00Z"))).toEqual(["ONS_2026_11.csv", "ONS_2026_12.csv"]);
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

  it("skips unconstrained rows (blank val_geracaolimitada) and computes curtailment as reference minus verified generation (ONS GNRa definition)", () => {
    const sample = [
      HEADER,
      "N;NORTE;MA;MARANHAO;PLANT A;A;-;2026-03-01 00:00:00;12.757;;389.1;20.721;;;;",
      "N;NORTE;MA;MARANHAO;PLANT B;B;-;2026-03-01 00:00:00;1.2;1.5;386.265;3;;ENE;SIS;",
    ].join("\n");
    const points = parseOnsCurtailmentCsv(sample);
    // Plant A has no cap → skipped. Plant B: ref(3) − verified generation(1.2) = 1.8 MW —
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

  it("reads ONS's own val_geracaonaorealizadaapurada column when the file carries it (2026+ files)", () => {
    const sample = [
      HEADER + ";id_pontoconexao;nom_pontoconexao;nom_agenteoperador;val_geracaonaorealizadaapurada;num_minutos_rel;num_minutos_cnf;num_minutos_ene;num_minutos_restricao",
      // ref − gen would be 1.8; GNRa says 1.7 (ONS applies RO-AO.BR.13 adjustments). GNRa wins.
      "N;NORTE;MA;MARANHAO;PLANT B;B;-;2026-09-01 00:00:00;1.2;1.5;386.265;3;;ENE;SIS;;X;Y;Z;1.7;0;0;30;30",
      // Constrained row with the column blank falls back to the recomputation.
      "N;NORTE;MA;MARANHAO;PLANT B;B;-;2026-09-01 00:30:00;1.2;1.5;386.265;3;;ENE;SIS;;X;Y;Z;;0;0;30;30",
    ].join("\n");
    expect(parseOnsCurtailmentCsv(sample)["brazil-maranhao"]).toEqual([
      { utcTimestamp: "2026-09-01T03:00:00.000Z", mw: 1.7, intervalHours: 0.5 },
      { utcTimestamp: "2026-09-01T03:30:00.000Z", mw: 1.8, intervalHours: 0.5 },
    ]);
  });

  it("never uses val_geracaoreferenciafinal (REL-only settlement column)", () => {
    const sample = [
      HEADER,
      // referenciafinal present and wildly different; result must still be ref − gen = 1.8.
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
