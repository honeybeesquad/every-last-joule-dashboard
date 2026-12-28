/** Just enough of an Excel reader for the operators' workbooks: cell values, no styles or formulas. */

import { unzipFiles } from "./unzip.js";

const ENTITIES: Readonly<Record<string, string>> = { amp: "&", lt: "<", gt: ">", quot: "\"", apos: "'" };

function decodeXml(value: string): string {
  return value.replace(/&(?:#(\d+)|#x([\da-f]+)|(amp|lt|gt|quot|apos));/gi, (_, dec, hex, name) =>
    name ? ENTITIES[name.toLowerCase()] : String.fromCodePoint(parseInt(dec ?? hex, dec ? 10 : 16)));
}

function parseSharedStrings(xml: string): string[] {
  return Array.from(xml.matchAll(/<si>([\s\S]*?)<\/si>/g)).map((match) =>
    Array.from(match[1].matchAll(/<t[^>]*>([\s\S]*?)<\/t>/g))
      .map((part) => decodeXml(part[1]))
      .join(""),
  );
}

function columnIndex(ref: string): number {
  const letters = ref.match(/[A-Z]+/)?.[0] ?? "";
  let out = 0;
  for (const letter of letters) out = out * 26 + letter.charCodeAt(0) - 64;
  return out - 1;
}

/** The cells of a workbook's first sheet, by row number (from 1) and then by column (from 0). */
export function readFirstSheet(zipBytes: Uint8Array): Map<number, Map<number, string>> {
  const files = unzipFiles(zipBytes, (name) => name === "xl/sharedStrings.xml" || name === "xl/worksheets/sheet1.xml");
  const strings = files.get("xl/sharedStrings.xml");
  const sheet = files.get("xl/worksheets/sheet1.xml");
  if (!strings || !sheet) throw new Error("workbook without its first sheet or its strings");
  const sharedStrings = parseSharedStrings(strings.toString("utf8"));

  const rows = new Map<number, Map<number, string>>();
  for (const match of sheet.toString("utf8").matchAll(/<c\s+([^>]*?[^/])>([\s\S]*?)<\/c>/g)) {
    const attrs = match[1];
    const ref = attrs.match(/r="([A-Z]+\d+)"/)?.[1];
    if (!ref) continue;
    const row = Number(ref.match(/\d+/)?.[0]);
    const type = attrs.match(/t="([^"]+)"/)?.[1];
    let value = match[2].match(/<v>([\s\S]*?)<\/v>/)?.[1] ?? "";
    if (type === "s") value = sharedStrings[Number(value)] ?? value;
    if (!rows.has(row)) rows.set(row, new Map());
    rows.get(row)?.set(columnIndex(ref), value);
  }
  return rows;
}
