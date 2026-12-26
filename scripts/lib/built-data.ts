import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

/**
 * The data files that the pages of the last build read, parsed. Null when there
 * is no build: `observable build` puts them into dist/_file/data/.
 */
export function builtData(root: string): unknown[] | null {
  const dir = join(root, "dist", "_file", "data");
  if (!existsSync(dir)) return null;
  return readdirSync(dir)
    .filter((name) => name.endsWith(".json"))
    .sort()
    .map((name) => JSON.parse(readFileSync(join(dir, name), "utf8")) as unknown);
}
