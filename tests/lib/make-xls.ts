import type { XlsCell } from "../../scripts/lib/xls";

/** A value, a short number given by its raw bits, or an empty record of another type. */
export type TestCell = XlsCell | { rk: number } | { record: number };

const SECTOR_BYTES = 512;
const END_OF_CHAIN = 0xfffffffe;
const FREE = 0xffffffff;
/** Streams under this size belong in another part of the file, which nothing here writes. */
const SMALLEST_STREAM = 4_096;

function bytes(length: number, fill: (data: Buffer) => void): Buffer {
  const data = Buffer.alloc(length);
  fill(data);
  return data;
}

const u16 = (value: number) => bytes(2, (data) => data.writeUInt16LE(value));
const u32 = (value: number) => bytes(4, (data) => data.writeUInt32LE(value));
const record = (type: number, ...parts: Buffer[]) => {
  const data = Buffer.concat(parts);
  return Buffer.concat([u16(type), u16(data.length), data]);
};

/** One byte a character where that is enough, else two, with the flag that says which. */
function characters(text: string): Buffer {
  const wide = /[^\u0000-\u00ff]/.test(text);
  return Buffer.concat([Buffer.from([wide ? 1 : 0]), Buffer.from(text, wide ? "utf16le" : "latin1")]);
}

/** The workbook stream. Text in the first column is written into its cell, other text goes into the shared list. */
function workbook(sheets: Record<string, TestCell[][]>): Buffer {
  const shared: string[] = [];
  const cell = (value: TestCell, row: number, column: number): Buffer => {
    const place = Buffer.concat([u16(row), u16(column), u16(0)]);
    if (value === null) return record(0x201, place);
    if (typeof value === "number") return record(0x203, place, bytes(8, (data) => data.writeDoubleLE(value)));
    if (typeof value === "object") {
      return "rk" in value ? record(0x27e, place, bytes(4, (data) => data.writeInt32LE(value.rk))) : record(value.record, place);
    }
    if (column === 0) return record(0x204, place, u16(value.length), characters(value));
    return record(0xfd, place, u32(shared.push(value) - 1));
  };
  const start = (part: number) => record(0x809, u16(0x600), u16(part), u16(0xdbb), u16(1996), Buffer.alloc(8));
  const [globals, end] = [start(0x05), record(0x0a)];

  const bodies = Object.values(sheets).map((rows) =>
    Buffer.concat([start(0x10), ...rows.flatMap((row, r) => row.map((value, c) => cell(value, r, c))), end]),
  );
  const strings = record(0xfc, u32(shared.length), u32(shared.length), ...shared.flatMap((text) => [u16(text.length), characters(text)]));
  const index = Object.keys(sheets).map((name) => record(0x85, u32(0), u16(0), Buffer.from([name.length]), characters(name)));
  let position = Buffer.concat([globals, ...index, strings, end]).length;
  index.forEach((entry, i) => {
    entry.writeUInt32LE(position, 4);
    position += bodies[i].length;
  });
  return Buffer.concat([globals, ...index, strings, end, ...bodies]);
}

/**
 * A small Excel 97 to 2003 workbook for tests. The parts of its workbook stream
 * go into the file from last to first, so that only the sector table gives
 * their order.
 */
export function makeXls(sheets: Record<string, TestCell[][]>, streamName = "Workbook"): Buffer {
  const book = workbook(sheets);
  const stream = Buffer.concat([book, Buffer.alloc(Math.max(0, SMALLEST_STREAM - book.length))]);
  const count = Math.ceil(stream.length / SECTOR_BYTES);
  const [tableSector, directorySector, firstOfStream] = [0, 1, 2];
  if (firstOfStream + count > SECTOR_BYTES / 4) throw new Error("makeXls: too large for one sector table");
  const sectorOf = (part: number) => firstOfStream + count - 1 - part;

  const table = bytes(SECTOR_BYTES, (data) => {
    for (let at = 0; at < SECTOR_BYTES; at += 4) data.writeUInt32LE(FREE, at);
    data.writeUInt32LE(0xfffffffd, 4 * tableSector);
    data.writeUInt32LE(END_OF_CHAIN, 4 * directorySector);
    for (let part = 0; part < count; part++) {
      data.writeUInt32LE(part + 1 < count ? sectorOf(part + 1) : END_OF_CHAIN, 4 * sectorOf(part));
    }
  });
  const entry = (name: string, type: number, sector: number, size: number) =>
    bytes(128, (data) => {
      data.write(name, "utf16le");
      data.writeUInt16LE(2 * name.length + 2, 64);
      data.writeUInt8(type, 66);
      for (const link of [68, 72, 76]) data.writeUInt32LE(FREE, link);
      data.writeUInt32LE(sector, 116);
      data.writeUInt32LE(size, 120);
    });
  const root = entry("Root Entry", 5, END_OF_CHAIN, 0);
  root.writeUInt32LE(1, 76);
  const directory = Buffer.concat([root, entry(streamName, 2, sectorOf(0), stream.length), Buffer.alloc(2 * 128)]);

  const header = bytes(SECTOR_BYTES, (data) => {
    data.write("d0cf11e0a1b11ae1", "hex");
    data.writeUInt16LE(0x3e, 24);
    data.writeUInt16LE(3, 26);
    data.writeUInt16LE(0xfffe, 28);
    data.writeUInt16LE(Math.log2(SECTOR_BYTES), 30);
    data.writeUInt16LE(6, 32);
    data.writeUInt32LE(1, 44);
    data.writeUInt32LE(directorySector, 48);
    data.writeUInt32LE(SMALLEST_STREAM, 56);
    data.writeUInt32LE(END_OF_CHAIN, 60);
    data.writeUInt32LE(END_OF_CHAIN, 68);
    for (let at = 76; at < SECTOR_BYTES; at += 4) data.writeUInt32LE(at === 76 ? tableSector : FREE, at);
  });

  const parts = Array.from({ length: count }, (_, i) =>
    bytes(SECTOR_BYTES, (data) => stream.copy(data, 0, SECTOR_BYTES * (count - 1 - i), SECTOR_BYTES * (count - i))),
  );
  return Buffer.concat([header, table, directory, ...parts]);
}
