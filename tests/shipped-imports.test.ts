import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, expect, it } from "vitest";

// Code that visitors run must come from this repo or from package-lock.json.
//
// Observable Framework resolves an `npm:` import on a CDN while it builds, and
// production rebuilds every three hours, so an unpinned one ships whatever was
// published most recently: until Dec 2026 the site ran a d3 the lockfile did
// not have. A bare import ("d3-geo") comes from node_modules, which the
// lockfile pins and checks.

const ROOT = join(__dirname, "..");
const SRC = join(ROOT, "src");

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    if (name.startsWith(".observablehq")) return [];
    const path = join(dir, name);
    return statSync(path).isDirectory() ? files(path) : /\.(js|ts|md)$/.test(name) ? [path] : [];
  });
}

const sources = files(SRC).map((path) => ({ path: relative(ROOT, path), text: readFileSync(path, "utf8") }));

describe("imports in shipped code", () => {
  it("finds the site's sources", () => {
    expect(sources.length).toBeGreaterThan(100);
  });

  it("never loads a module from a CDN or a URL", () => {
    const remote = /(?:from|import)\s*\(?\s*["'](?:npm:|jsr:|https?:|\/\/)[^"']*["']/g;
    const found = sources.flatMap(({ path, text }) => [...text.matchAll(remote)].map((m) => `${path}: ${m[0]}`));
    expect(found).toEqual([]);
  });

  it("does not use a name that Framework fetches from the CDN by itself", () => {
    // In a page's code cells these are implicit npm: imports.
    const implicit = /(?<![\w.$"'`/-])(?:Plot|Inputs|htl|aq|Arrow|echarts|mapboxgl|vg|vgplot|duckdb|mermaid|L)\s*\.\s*\w+\s*\(/g;
    const cells = sources.filter(({ path }) => path.endsWith(".md")).flatMap(({ path, text }) =>
      [...text.matchAll(/```js\n([\s\S]*?)```/g)].map((m) => ({ path, code: m[1].replace(/\/\/.*$/gm, "") })));
    expect(cells.length).toBeGreaterThan(0);
    expect(cells.flatMap(({ path, code }) => [...code.matchAll(implicit)].map((m) => `${path}: ${m[0]}`))).toEqual([]);
  });

  it("has every bare import in the lockfile, with a checksum", () => {
    const lock = JSON.parse(readFileSync(join(ROOT, "package-lock.json"), "utf8")).packages;
    // Only code the browser runs: loaders in src/data run at build time.
    const client = sources.filter(({ path }) => !path.startsWith("src/data/"));
    const bare = new Set(client.flatMap(({ text }) =>
      [...text.matchAll(/^import .* from "([a-z@][^":]*)";$/gm)].map((m) => m[1])));
    expect([...bare].sort()).toEqual(expect.arrayContaining(["d3-geo", "topojson-client"]));
    for (const name of ["d3-geo", "topojson-client"]) expect(lock[`node_modules/${name}`]?.integrity, name).toMatch(/^sha512-/);
  });
});
