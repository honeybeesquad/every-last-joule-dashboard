import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const { headers } = JSON.parse(readFileSync(new URL("../vercel.json", import.meta.url), "utf8")) as {
  headers: Array<{ source: string; headers: Array<{ key: string; value: string }> }>;
};
/** The headers a path gets, as Vercel matches them. */
const sent = (path: string) =>
  Object.fromEntries(headers.filter((rule) => new RegExp(`^${rule.source}$`).test(path)).flatMap((rule) => rule.headers.map((h) => [h.key, h.value])));

describe("caching in vercel.json", () => {
  const files = ["/_file/data/kenya.1a2b3c4d.json", "/fonts/SchibstedGrotesk-Variable.woff2"];

  it("lets a browser reuse the data files, whose names change with their content, and the fonts", () => {
    for (const file of files) expect(sent(file)["Cache-Control"], file).toMatch(/^public, max-age=\d+/);
  });

  // Vercel sends these headers with a "not found" reply too (checked on a
  // preview, 2026-12-23), and Chrome keeps that reply like any other. The page
  // asks for a failed data file again past the cache (data-loaders.js) and can
  // do without a font. A script or a stylesheet it can neither do without nor
  // ask for again, so a kept failure would leave it broken after every reload.
  it("has the scripts and stylesheets checked every time", () => {
    for (const file of ["/_import/globe.1a2b3c4d.js", "/_node/d3-geo@3.1.2/index.1a2b3c4d.js",
      "/_observablehq/client.1a2b3c4d.js", "/_file/style.1a2b3c4d.css"]) {
      expect(sent(file)["Cache-Control"], file).toBeUndefined();
    }
  });

  it("keeps nothing for good, because a missing file gets the same header", () => {
    for (const file of files) {
      expect(sent(file)["Cache-Control"], file).not.toMatch(/immutable/);
      expect(Number(/max-age=(\d+)/.exec(sent(file)["Cache-Control"])?.[1]), file).toBeLessThanOrEqual(86_400);
    }
  });

  it("leaves pages to be checked every time, so a refresh of the data shows", () => {
    for (const page of ["/", "/regions", "/region/ercot-west-wind", "/embed/globe", "/sitemap.xml"]) {
      expect(sent(page)["Cache-Control"], page).toBeUndefined();
    }
  });
});
