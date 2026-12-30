/** Brazil's yearly sum must not come from part of the files: ONS has one file a month, and rewrites them. */
import { afterEach, describe, expect, it, vi } from "vitest";
import { checkPlants, filesOf, parseRemoteCsv } from "../../scripts/research/brazil-ons-calendar-year.mjs";

const URL_OF_JUNE = "https://example.test/RESTRICAO_COFF_EOLICA_2025_06.csv";
const HEADER =
  "id_estado;din_instante;val_geracao;val_geracaolimitada;val_disponibilidade;val_geracaoreferencia;val_geracaoreferenciafinal;" +
  "cod_razaorestricao;dsc_restricao;val_geracaonaorealizadaapurada;val_geracaonaorealizadaapuradafinal";

/**
 * A plant in Bahia with a limit in the first half hour of each day. ONS first estimates a loss of 20 MW, and then 15,
 * because the plant declared 95 available. The reason runs over two lines.
 */
const june = (halfHours = 30 * 48, final = "15") =>
  [
    HEADER,
    ...Array.from({ length: halfHours }, (_, i) => {
      const at = new Date(Date.UTC(2025, 5, 1) + i * 30 * 60_000).toISOString().slice(0, 19).replace("T", " ");
      return i % 48 === 0 ? `BA;${at};80;80;95;100;95;ENE;"Line 1; line 2\n - IO-ON.NE.2OE";20;${final}` : `BA;${at};95;;95;100;;;;;`;
    }),
  ].join("\n");

const answer = (response: Response) => vi.stubGlobal("fetch", vi.fn(async () => response));

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("a month of ONS's cuts", () => {
  it("adds up ONS's final figure for the half hours with a limit, with its first estimate beside it", async () => {
    answer(new Response(june()));
    const totals = new Map();
    await parseRemoteCsv(URL_OF_JUNE, "wind", "2025-06", totals, []);
    const bahia = totals.get("brazil-bahia-wind");
    expect(bahia.curtailedTWh * 1e6).toBeCloseTo(30 * 15 * 0.5, 6);
    expect(bahia.firstEstimateTWh * 1e6).toBeCloseTo(30 * 20 * 0.5, 6);
    expect(bahia).toMatchObject({ finalRows: 30, finalAbsDiffMW: 0 });
    expect([...totals.keys()]).toEqual(["brazil-bahia-wind"]);
  });

  it("takes the first estimate where ONS left the final figure blank, and counts those half hours", async () => {
    answer(new Response(june(undefined, "")));
    const [totals, files] = [new Map(), []];
    await parseRemoteCsv(URL_OF_JUNE, "wind", "2025-06", totals, files);
    expect(totals.get("brazil-bahia-wind").curtailedTWh * 1e6).toBeCloseTo(30 * 20 * 0.5, 6);
    expect(files).toMatchObject([{ withoutFinal: 30 }]);
  });

  it("stops at a file without the column for the final figure", async () => {
    answer(new Response(june().replace(";val_geracaonaorealizadaapuradafinal", "")));
    await expect(parseRemoteCsv(URL_OF_JUNE, "wind", "2025-06", new Map(), [])).rejects.toThrow("missing val_geracaonaorealizadaapuradafinal");
  });

  it("hands on every record, with a zero where there was no limit", async () => {
    answer(new Response(june()));
    const records: [string, string, number][] = [];
    await parseRemoteCsv(URL_OF_JUNE, "wind", "2025-06", new Map(), [], (...record: [string, string, number]) => records.push(record));
    expect(records).toHaveLength(30 * 48);
    expect(records.slice(0, 2)).toEqual([["brazil-bahia-wind", "2025-06-01 00:00:00", 7.5], ["brazil-bahia-wind", "2025-06-01 00:30:00", 0]]);
  });

  it("stops at a file that does not come", async () => {
    answer(new Response("", { status: 503 }));
    await expect(parseRemoteCsv(URL_OF_JUNE, "wind", "2025-06", new Map(), [])).rejects.toThrow("HTTP 503");
  });

  it("stops at a file that lacks a half hour", async () => {
    answer(new Response(june(30 * 48 - 1)));
    await expect(parseRemoteCsv(URL_OF_JUNE, "wind", "2025-06", new Map(), [])).rejects.toThrow("1439 of 1440 half hours");
  });

  it("stops at a file that ends within a record", async () => {
    answer(new Response(`${june()}\nBA;2025-06-01 00:00:00;80;80;95;100;95;ENE;"Line 1`));
    await expect(parseRemoteCsv(URL_OF_JUNE, "wind", "2025-06", new Map(), [])).rejects.toThrow("An open quote");
  });

  it("stops when the number of plants moves by more than 5% in a month", () => {
    const months = (...plants: number[]) => plants.map((count, i) => ({ url: `month ${i + 1}`, plants: count }));
    expect(() => checkPlants(months(156, 149, 156))).not.toThrow();
    expect(() => checkPlants(months(156, 148, 156))).toThrow("148.0 plants in month 2, 156.0 the month before");
    expect(() => checkPlants(months(100, 157, 157))).toThrow("157.0 plants in month 2, 100.0 the month before");
  });
});

describe("the files of a year", () => {
  it("begin with October 2021 for wind and April 2024 for solar", () => {
    const list = (year: number) => filesOf(year).map(({ fuel, month }) => `${fuel} ${month}`);
    expect(list(2020)).toEqual([]);
    expect(list(2021)).toEqual(["wind 2021-10", "wind 2021-11", "wind 2021-12"]);
    expect(list(2024).filter((file) => file.startsWith("solar"))).toHaveLength(9);
    expect(filesOf(2025)).toHaveLength(24);
    expect(filesOf(2025)[1].url).toMatch(/restricao_coff_fotovoltaica_tm\/RESTRICAO_COFF_FOTOVOLTAICA_2025_01\.csv$/);
  });
});
