import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

// AUTOMATION_TOKEN can push to this repository, and main is what production
// deploys. A job that installs packages runs other people's code, so the token
// must never be in the same job: actions/checkout leaves it in .git/config,
// where any of those packages could read it.

const DIR = join(__dirname, "../.github/workflows");

/** Each job's text, by "file: job". Jobs are the two-space keys under `jobs:`. */
function jobs(): Map<string, string> {
  const found = new Map<string, string>();
  for (const file of readdirSync(DIR).filter((f) => f.endsWith(".yml"))) {
    const text = readFileSync(join(DIR, file), "utf8").replace(/^\s*#.*$/gm, "");
    const body = text.slice(text.search(/^jobs:$/m));
    const starts = [...body.matchAll(/^ {2}([\w-]+):\s*$/gm)];
    starts.forEach((m, i) => found.set(`${file}: ${m[1]}`, body.slice(m.index, starts[i + 1]?.index)));
  }
  return found;
}

const INSTALLS = /\b(?:npm (?:ci|i|install)|npx|pnpm|yarn|pip3? install|uv pip|pipx)\b/;

describe("workflow jobs", () => {
  it("are all found", () => {
    expect([...jobs().keys()]).toEqual(expect.arrayContaining([
      "ci.yml: verify", "history-append.yml: append", "history-append.yml: publish",
      "nicaragua-capture.yml: capture", "nicaragua-capture.yml: publish",
      "hydro-quebec-capture.yml: capture", "hydro-quebec-capture.yml: publish",
      "ercot-capture.yml: capture", "ercot-capture.yml: publish",
    ]));
  });

  it("never install packages where AUTOMATION_TOKEN is in reach", () => {
    const both = [...jobs()].filter(([, text]) => INSTALLS.test(text) && text.includes("AUTOMATION_TOKEN"));
    expect(both.map(([name]) => name)).toEqual([]);
  });

  it("publish a captured file from the commit it was built on", () => {
    for (const [name, from] of [
      ["history-append.yml: publish", "append"],
      ["nicaragua-capture.yml: publish", "capture"],
      ["hydro-quebec-capture.yml: publish", "capture"],
      ["ercot-capture.yml: publish", "capture"],
    ]) {
      expect(jobs().get(name), name).toContain(`ref: \${{ needs.${from}.outputs.base }}`);
      expect(jobs().get(name!.replace("publish", from!)), name).toContain('echo "base=$(git rev-parse HEAD)"');
    }
  });

  it("only read the repository where they install packages for a data capture", () => {
    for (const name of ["history-append.yml: append", "nicaragua-capture.yml: capture", "hydro-quebec-capture.yml: capture", "ercot-capture.yml: capture"]) {
      const permissions = /^ {4}permissions:\n((?: {6}\S.*\n)+)/m.exec(jobs().get(name)!)?.[1];
      expect(permissions, name).toBe("      contents: read\n");
    }
  });
});
