import { inflateRawSync } from "node:zlib";

const LOCAL_FILE_SIG = 0x04034b50;
const CENTRAL_FILE_SIG = 0x02014b50;
const END_SIG = 0x06054b50;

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

/**
 * The files of a ZIP that `want` accepts, by name. Reads the central directory
 * at the end, so it takes streamed ZIPs too (sizes in a data descriptor,
 * general-purpose bit 3). Store (0) and deflate (8) only; no ZIP64.
 */
export function unzipFiles(buf: Uint8Array, want: (name: string) => boolean): Map<string, Buffer> {
  const b = Buffer.from(buf.buffer, buf.byteOffset, buf.byteLength);
  // The end record is 22 bytes and a comment of up to 65,535.
  const floor = Math.max(0, b.length - 22 - 0xffff);
  let end = b.length - 22;
  while (end >= floor && b.readUInt32LE(end) !== END_SIG) end--;
  if (end < floor) throw new Error("not a ZIP: no end record");

  const files = new Map<string, Buffer>();
  let at = b.readUInt32LE(end + 16);
  for (let i = b.readUInt16LE(end + 10); i > 0; i--) {
    if (at + 46 > b.length || b.readUInt32LE(at) !== CENTRAL_FILE_SIG) throw new Error("ZIP central directory damaged");
    const method = b.readUInt16LE(at + 10);
    const compSize = b.readUInt32LE(at + 20);
    const nameEnd = at + 46 + b.readUInt16LE(at + 28);
    const name = b.toString("utf8", at + 46, nameEnd);
    const local = b.readUInt32LE(at + 42);
    at = nameEnd + b.readUInt16LE(at + 30) + b.readUInt16LE(at + 32);
    if (!want(name)) continue;
    if (local + 30 > b.length || b.readUInt32LE(local) !== LOCAL_FILE_SIG) throw new Error(`ZIP entry damaged: ${name}`);
    const dataStart = local + 30 + b.readUInt16LE(local + 26) + b.readUInt16LE(local + 28);
    if (dataStart + compSize > b.length) throw new Error(`ZIP entry truncated: ${name}`);
    files.set(name, extract(b.subarray(dataStart, dataStart + compSize), method));
  }
  return files;
}
