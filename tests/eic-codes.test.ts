import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const CHARACTERS = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ-";

/** The last character of an Energy Identification Code follows from the 15 before it. */
function checkCharacter(code: string): string {
  const sum = [...code.slice(0, 15)].reduce((acc, c, i) => acc + CHARACTERS.indexOf(c) * (16 - i), 0);
  return CHARACTERS[36 - ((sum - 1) % 37)];
}

/** The grid areas that loaders and scripts ask ENTSO-E for. */
function areaCodes(): string[] {
  const files = ["src/data", "src/lib", "scripts"].flatMap((dir) =>
    readdirSync(join(__dirname, "..", dir), { recursive: true, encoding: "utf8" })
      .filter((file) => /\.(ts|js|mjs|json|py|sh)$/.test(file))
      .map((file) => join(__dirname, "..", dir, file)));
  return [...new Set(files.flatMap((file) => readFileSync(file, "utf8").match(/\b10Y[0-9A-Z-]{13}/g) ?? []))];
}

describe("ENTSO-E area codes", () => {
  // ENTSO-E answers a code that does not exist as it does an area without data. Until December
  // 2026 Bergen, Lithuania, Kosovo and the south of Italy had such codes here, and looked empty.
  it("end in the character that the rest of the code gives", () => {
    expect(checkCharacter("10YNO-5--------8")).toBe("-"); // Bergen's, until then
    const codes = areaCodes();
    expect(codes.length).toBeGreaterThan(30);
    expect(codes.filter((code) => checkCharacter(code) !== code[15])).toEqual([]);
  });
});
