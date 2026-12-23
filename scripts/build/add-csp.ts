#!/usr/bin/env tsx
/**
 * Add the Content Security Policy to every page in dist (see src/lib/csp.ts).
 * Runs after `observable build`, as part of `npm run postbuild`. A page it
 * cannot handle fails the build, which leaves the live deployment as it is.
 */
import { readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { join, relative } from "node:path";
import { withCsp } from "../../src/lib/csp.ts";

const DIST = join(import.meta.dirname, "../../dist");

function pages(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return pages(path);
    return name.endsWith(".html") ? [path] : [];
  });
}

const found = pages(DIST);
if (found.length === 0) throw new Error(`no pages in ${DIST}`);
for (const path of found) {
  try {
    writeFileSync(path, withCsp(readFileSync(path, "utf8")));
  } catch (error) {
    throw new Error(`${relative(DIST, path)}: ${(error as Error).message}`);
  }
}
console.log(`[csp] policy added to ${found.length} pages`);
