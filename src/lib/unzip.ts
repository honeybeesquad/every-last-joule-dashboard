import { inflateRawSync } from "node:zlib";

const LOCAL_FILE_SIG = 0x04034b50;
const CENTRAL_FILE_SIG = 0x02014b50;
const END_SIG = 0x06054b50;
const ZIP64_LOCATOR_SIG = 0x07064b50;
const ZIP64_END_SIG = 0x06064b50;
/** In the place of a size or an offset: the value is in the ZIP64 part. Some tools write files of any size this way. */
const IN_ZIP64 = 0xffffffff;

function extract(compressed: Buffer, method: number): Buffer {
  if (method === 0) return compressed;
  if (method === 8) return inflateRawSync(compressed);
  throw new Error(`unsupported ZIP method ${method}`);
}

/**
 * First file in a ZIP as UTF-8 text. Store (0) and deflate (8) only.
 * Data-descriptor zips (general-purpose bit 3) are rejected.
 */
export function unzipFirstText(buf: Uint8Array): string {
  const b = Buffer.from(buf.buffer, buf.byteOffset, buf.byteLength);
  if (b.length < 30 || b.readUInt32LE(0) !== LOCAL_FILE_SIG) {
    throw new Error("not a ZIP local-file record");
  }
  const flags = b.readUInt16LE(6);
  const method = b.readUInt16LE(8);
  const compSize = b.readUInt32LE(18);
  const nameLen = b.readUInt16LE(26);
  const extraLen = b.readUInt16LE(28);
  if (flags & 0x8) {
    throw new Error("ZIP data descriptor (bit 3) not supported");
  }
  const dataStart = 30 + nameLen + extraLen;
  if (dataStart + compSize > b.length) {
    throw new Error("ZIP local file truncated");
  }
  return extract(b.subarray(dataStart, dataStart + compSize), method).toString("utf8");
}

/** The start of the central directory and the number of its entries, for an end record at `end`. */
function centralDirectory(b: Buffer, end: number): { at: number; entries: number } {
  const at = b.readUInt32LE(end + 16);
  if (at !== IN_ZIP64) return { at, entries: b.readUInt16LE(end + 10) };
  // The locator, 20 bytes in front of the end record, says where the ZIP64 end record is.
  const zip64End = end >= 20 && b.readUInt32LE(end - 20) === ZIP64_LOCATOR_SIG ? Number(b.readBigUInt64LE(end - 12)) : b.length;
  if (zip64End + 56 > b.length || b.readUInt32LE(zip64End) !== ZIP64_END_SIG) throw new Error("ZIP central directory damaged");
  return { at: Number(b.readBigUInt64LE(zip64End + 48)), entries: Number(b.readBigUInt64LE(zip64End + 32)) };
}

/** An entry's size, compressed size and offset. Those that the entry leaves to ZIP64 follow in this order in the extra field with id 1. */
function sizesAndOffset(entry: Buffer, extra: Buffer): number[] {
  let at = 0;
  while (at + 4 <= extra.length && extra.readUInt16LE(at) !== 1) at += 4 + extra.readUInt16LE(at + 2);
  at += 4;
  return [entry.readUInt32LE(24), entry.readUInt32LE(20), entry.readUInt32LE(42)].map((value) => {
    if (value !== IN_ZIP64 || at + 8 > extra.length) return value;
    at += 8;
    return Number(extra.readBigUInt64LE(at - 8));
  });
}

/**
 * The files of a ZIP that `want` accepts, by name. Reads the central directory
 * at the end, so it takes streamed ZIPs too (sizes in a data descriptor,
 * general-purpose bit 3), and ZIP64. Store (0) and deflate (8) only.
 */
export function unzipFiles(buf: Uint8Array, want: (name: string) => boolean): Map<string, Buffer> {
  const b = Buffer.from(buf.buffer, buf.byteOffset, buf.byteLength);
  // The end record is 22 bytes and a comment of up to 65,535.
  const floor = Math.max(0, b.length - 22 - 0xffff);
  let end = b.length - 22;
  while (end >= floor && b.readUInt32LE(end) !== END_SIG) end--;
  if (end < floor) throw new Error("not a ZIP: no end record");

  const files = new Map<string, Buffer>();
  let { at, entries } = centralDirectory(b, end);
  for (; entries > 0; entries--) {
    if (at + 46 > b.length || b.readUInt32LE(at) !== CENTRAL_FILE_SIG) throw new Error("ZIP central directory damaged");
    const method = b.readUInt16LE(at + 10);
    const nameEnd = at + 46 + b.readUInt16LE(at + 28);
    const name = b.toString("utf8", at + 46, nameEnd);
    const extraEnd = nameEnd + b.readUInt16LE(at + 30);
    const [, compSize, local] = sizesAndOffset(b.subarray(at), b.subarray(nameEnd, extraEnd));
    at = extraEnd + b.readUInt16LE(at + 32);
    if (!want(name)) continue;
    if (local + 30 > b.length || b.readUInt32LE(local) !== LOCAL_FILE_SIG) throw new Error(`ZIP entry damaged: ${name}`);
    const dataStart = local + 30 + b.readUInt16LE(local + 26) + b.readUInt16LE(local + 28);
    if (dataStart + compSize > b.length) throw new Error(`ZIP entry truncated: ${name}`);
    files.set(name, extract(b.subarray(dataStart, dataStart + compSize), method));
  }
  return files;
}
