import { describe, expect, it } from "vitest";
import { unzipFiles } from "../../src/lib/unzip.js";
import { makeZip } from "./make-zip.js";

const text = (files: Map<string, Buffer>) => Object.fromEntries([...files].map(([name, data]) => [name, data.toString()]));

describe("unzipFiles", () => {
  it("returns the wanted files by name, deflated or stored", () => {
    const zip = makeZip([
      { name: "a.csv", data: "one\n".repeat(50) },
      { name: "readme.txt", data: "skip me" },
      { name: "b.csv", data: "two", stored: true },
    ]);
    expect(text(unzipFiles(zip, (name) => name.endsWith(".csv")))).toEqual({ "a.csv": "one\n".repeat(50), "b.csv": "two" });
  });

  it("reads a streamed ZIP, whose sizes come after the data", () => {
    const zip = makeZip([
      { name: "a.csv", data: "one", streamed: true },
      { name: "b.csv", data: "two", streamed: true },
    ]);
    expect(text(unzipFiles(zip, () => true))).toEqual({ "a.csv": "one", "b.csv": "two" });
  });

  it("reads ZIP64, with the sizes, the offset and the place of the directory in the longer fields", () => {
    const streamed = makeZip([{ name: "first.csv", data: "skip me" }, { name: "a.csv", data: "one\n".repeat(50), zip64: true }, { name: "b.csv", data: "two" }]);
    expect(text(unzipFiles(streamed, (name) => name !== "first.csv"))).toEqual({ "a.csv": "one\n".repeat(50), "b.csv": "two" });
    // printf '{"data":{"facilityScadaDispatchIntervals":[]}}' | zip -fz day.zip -
    const byInfoZip = Buffer.from(
      "UEsDBC0AAAAAANkUml0F1b7Y//////////8BABQALQEAEAAuAAAAAAAAAC4AAAAAAAAAeyJkYXRhIjp7ImZhY2lsaXR5U2NhZGFEaXNwYXRjaEludGVydmFscyI6W119fVBLAQIeAy0A" +
      "AAAAANkUml0F1b7YLgAAAP////8BAAwAAAAAAAEAAACAEQAAAAAtAQAIAC4AAAAAAAAAUEsGBiwAAAAAAAAAHgMtAAAAAAAAAAAAAQAAAAAAAAABAAAAAAAAADsAAAAAAAAAYQAAAAAA" +
      "AABQSwYHAAAAAJwAAAAAAAAAAQAAAFBLBQYAAAAAAQABADsAAAD/////AAA=",
      "base64",
    );
    expect(text(unzipFiles(byInfoZip, () => true))).toEqual({ "-": '{"data":{"facilityScadaDispatchIntervals":[]}}' });
  });

  it("reads a ZIP inside a ZIP, and one that ends in a comment", () => {
    const inner = makeZip([{ name: "sheet.csv", data: "x;y" }], "made by hand");
    const outer = makeZip([{ name: "day.zip", data: inner, streamed: true }]);
    const day = unzipFiles(outer, () => true).get("day.zip")!;
    expect(text(unzipFiles(day, () => true))).toEqual({ "sheet.csv": "x;y" });
  });

  it("takes a view into a larger buffer", () => {
    const zip = makeZip([{ name: "a.csv", data: "one" }]);
    const padded = new Uint8Array(zip.length + 20);
    padded.set(zip, 7);
    expect(text(unzipFiles(padded.subarray(7, 7 + zip.length), () => true))).toEqual({ "a.csv": "one" });
  });

  it("rejects a page of text, an empty body and a download that was cut short", () => {
    expect(() => unzipFiles(Buffer.from("<html>403 Forbidden</html>"), () => true)).toThrow(/not a ZIP/);
    expect(() => unzipFiles(new Uint8Array(0), () => true)).toThrow(/not a ZIP/);
    const zip = makeZip([{ name: "a.csv", data: "one".repeat(100), stored: true }]);
    expect(() => unzipFiles(zip.subarray(0, zip.length - 30), () => true)).toThrow(/not a ZIP/);
    // The end is there but the start is missing.
    expect(() => unzipFiles(zip.subarray(40), () => true)).toThrow(/ZIP central directory damaged/);
  });

  it("names a file it cannot unpack", () => {
    const zip = makeZip([{ name: "a.csv", data: "one" }]);
    zip.writeUInt32LE(0, 0);
    expect(() => unzipFiles(zip, () => true)).toThrow(/ZIP entry damaged: a\.csv/);
    const tooLong = makeZip([{ name: "a.csv", data: "one", stored: true }]);
    tooLong.writeUInt32LE(9_999, tooLong.indexOf(Buffer.from([0x50, 0x4b, 0x01, 0x02])) + 20);
    expect(() => unzipFiles(tooLong, () => true)).toThrow(/ZIP entry truncated: a\.csv/);
  });
});
