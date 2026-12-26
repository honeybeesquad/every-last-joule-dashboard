/** Brazil's yearly sum must not come from part of the files: ONS has one file a month, and rewrites them. */
import { afterEach, describe, expect, it, vi } from "vitest";
import { checkPlants, parseRemoteCsv } from "../../scripts/research/brazil-ons-calendar-year.mjs";

const URL_OF_JUNE = "https://example.test/RESTRICAO_COFF_EOLICA_2025_06.csv";
const HEADER = "id_estado;din_instante;val_geracao;val_geracaolimitada;val_geracaoreferencia;cod_razaorestricao;dsc_restricao;val_geracaonaorealizadaapurada";

/** A plant in Bahia with a limit in the first half hour of each day, when it loses 20 MW. The reason runs over two lines. */
const june = (halfHours = 30 * 48) =>
  [
    HEADER,
    ...Array.from({ length: halfHours }, (_, i) => {
      const at = new Date(Date.UTC(2025, 5, 1) + i * 30 * 60_000).toISOString().slice(0, 19).replace("T", " ");
      return i % 48 === 0 ? `BA;${at};80;80;100;ENE;"Line 1; line 2\n - IO-ON.NE.2OE";20` : `BA;${at};95;;100;;;`;
    }),
  ].join("\n");

const answer = (response: Response) => vi.stubGlobal("fetch", vi.fn(async () => response));

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("a month of ONS's cuts", () => {
  it("adds up the lost energy of the half hours with a limit", async () => {
    answer(new Response(june()));
    const totals = new Map();
    await parseRemoteCsv(URL_OF_JUNE, "wind", "2025-06", totals, []);
    expect(totals.get("brazil-bahia-wind").curtailedTWh * 1e6).toBeCloseTo(30 * 20 * 0.5, 6);
    expect(totals.get("brazil-bahia-wind").gnraRows).toBe(30);
    expect([...totals.keys()]).toEqual(["brazil-bahia-wind"]);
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
    answer(new Response(`${june()}\nBA;2025-06-01 00:00:00;80;80;100;ENE;"Line 1`));
    await expect(parseRemoteCsv(URL_OF_JUNE, "wind", "2025-06", new Map(), [])).rejects.toThrow("An open quote");
  });

  it("stops when the number of plants moves by more than 5% in a month", () => {
    const months = (...plants: number[]) => plants.map((count, i) => ({ url: `month ${i + 1}`, plants: count }));
    expect(() => checkPlants(months(156, 149, 156))).not.toThrow();
    expect(() => checkPlants(months(156, 148, 156))).toThrow("148.0 plants in month 2, 156.0 the month before");
    expect(() => checkPlants(months(100, 157, 157))).toThrow("157.0 plants in month 2, 100.0 the month before");
  });
});
