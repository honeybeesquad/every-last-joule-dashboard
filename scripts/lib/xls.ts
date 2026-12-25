/**
 * Reads old Excel workbooks (.xls, Excel 97 to 2003), which REE published until
 * September 2026. It takes the cells that those files have: text and numbers.
 * A date comes as Excel's day number. It throws on a formula, an error value or
 * formatted text, so that no cell goes missing without notice.
 *
 * The file is a small file system (OLE2) with the workbook in one of its
 * streams, and that stream is a list of records (BIFF8). Microsoft describes
 * both: [MS-CFB] and [MS-XLS].
 */
export type XlsCell = string | number | null;

const OLE_SIGNATURE = "d0cf11e0a1b11ae1";
const HEADER_FAT_SECTORS = 109;
/** Sector numbers from here on are markers: end of a chain, free and so on. */
const FIRST_MARKER = 0xfffffffa;
const DIRECTORY_ENTRY_BYTES = 128;

const RECORD = {
  EOF: 0x0a,
  CONTINUE: 0x3c,
  SHEET: 0x85,
  SHARED_STRINGS: 0xfc,
  SHARED_STRING_CELL: 0xfd,
  NUMBER_CELL: 0x203,
  TEXT_CELL: 0x204,
  SHORT_NUMBER_CELL: 0x27e,
} as const;
/** Cells that are not read: a formula, a row of short numbers, formatted text, and a truth or error value. */
const UNREAD_CELLS = new Map([
  [0x06, "a formula"],
  [0xbd, "a row of short numbers"],
  [0xd6, "formatted text"],
  [0x205, "a truth or error value"],
]);

export function isXls(buf: Uint8Array): boolean {
  return Buffer.from(buf.subarray(0, 8)).toString("hex") === OLE_SIGNATURE;
}

/** The workbook stream out of the OLE2 container. */
function workbookStream(file: Buffer): Buffer {
  const sectorBytes = 1 << file.readUInt16LE(30);
  const sector = (n: number) => file.subarray((n + 1) * sectorBytes, (n + 2) * sectorBytes);
  if (file.readUInt32LE(72) > 0) throw new Error("xls: a file this large is not supported");

  const next: number[] = [];
  for (let i = 0; i < HEADER_FAT_SECTORS; i++) {
    const n = file.readUInt32LE(76 + 4 * i);
    if (n >= FIRST_MARKER) break;
    const table = sector(n);
    for (let at = 0; at + 4 <= table.length; at += 4) next.push(table.readUInt32LE(at));
  }
  const chain = (first: number): Buffer => {
    const parts: Buffer[] = [];
    for (let n = first; n < FIRST_MARKER; n = next[n]) {
      if (next[n] === undefined || parts.length > next.length) throw new Error("xls: damaged sector table");
      parts.push(sector(n));
    }
    return Buffer.concat(parts);
  };

  const directory = chain(file.readUInt32LE(48));
  for (let at = 0; at + DIRECTORY_ENTRY_BYTES <= directory.length; at += DIRECTORY_ENTRY_BYTES) {
    const name = directory.toString("utf16le", at, at + Math.max(0, directory.readUInt16LE(at + 64) - 2));
    if (name !== "Workbook") continue;
    const size = directory.readUInt32LE(at + 120);
    // Smaller streams are kept in another place.
    if (size < file.readUInt32LE(56)) throw new Error("xls: a workbook this small is not supported");
    const stream = chain(directory.readUInt32LE(at + 116));
    if (stream.length < size) throw new Error("xls: the workbook is cut short");
    return stream.subarray(0, size);
  }
  throw new Error("xls: no Workbook stream (is it older than Excel 97?)");
}

interface BiffRecord {
  type: number;
  data: Buffer;
}

/** The records from a position to the end of that part of the workbook. */
function* records(book: Buffer, start: number): Generator<BiffRecord> {
  let at = start;
  while (at + 4 <= book.length) {
    const type = book.readUInt16LE(at);
    const end = at + 4 + book.readUInt16LE(at + 2);
    if (end > book.length) break;
    if (type === RECORD.EOF) return;
    yield { type, data: book.subarray(at + 4, end) };
    at = end;
  }
  throw new Error("xls: the workbook is cut short");
}

/** Text of `length` characters whose flags are at `at`: two bytes a character if the lowest is set, else one. */
function text(data: Buffer, at: number, length: number): string {
  const wide = (data[at] & 1) === 1;
  return data.toString(wide ? "utf16le" : "latin1", at + 1, at + 1 + (wide ? 2 * length : length));
}

function sharedStrings(data: Buffer): string[] {
  const strings: string[] = [];
  let at = 8;
  for (let left = data.readUInt32LE(4); left > 0; left--) {
    const length = data.readUInt16LE(at);
    const flags = data[at + 2];
    if (flags & ~1) throw new Error("xls: shared text with formats is not supported");
    strings.push(text(data, at + 2, length));
    at += 3 + (flags & 1 ? 2 * length : length);
  }
  return strings;
}

/** An RK number: 30 bits that are a whole number or the top of a double, and a flag for hundredths. */
function shortNumber(rk: number): number {
  let value = rk >> 2;
  if (!(rk & 2)) {
    const double = Buffer.alloc(8);
    double.writeInt32LE(rk & ~3, 4);
    value = double.readDoubleLE(0);
  }
  return rk & 1 ? value / 100 : value;
}

/** The sheets that `want` accepts, by name, as rows of cells. A cell without a value is null. */
export function readXls(buf: Uint8Array, want: (sheet: string) => boolean): Map<string, XlsCell[][]> {
  if (!isXls(buf)) throw new Error("xls: not an Excel 97 to 2003 workbook");
  const book = workbookStream(Buffer.from(buf.buffer, buf.byteOffset, buf.byteLength));

  let strings: string[] = [];
  const starts = new Map<string, number>();
  let previous = 0;
  for (const { type, data } of records(book, 0)) {
    if (type === RECORD.SHEET) starts.set(text(data, 7, data[6]), data.readUInt32LE(0));
    if (type === RECORD.SHARED_STRINGS) strings = sharedStrings(data);
    if (type === RECORD.CONTINUE && previous === RECORD.SHARED_STRINGS) throw new Error("xls: this much shared text is not supported");
    previous = type;
  }

  const sheets = new Map<string, XlsCell[][]>();
  for (const [name, start] of starts) {
    if (!want(name)) continue;
    const rows: XlsCell[][] = [];
    const set = (data: Buffer, value: XlsCell) => {
      const [row, column] = [data.readUInt16LE(0), data.readUInt16LE(2)];
      while (rows.length <= row) rows.push([]);
      while (rows[row].length < column) rows[row].push(null);
      rows[row][column] = value;
    };
    for (const { type, data } of records(book, start)) {
      if (type === RECORD.TEXT_CELL) set(data, text(data, 8, data.readUInt16LE(6)));
      else if (type === RECORD.SHARED_STRING_CELL) set(data, strings[data.readUInt32LE(6)]);
      else if (type === RECORD.NUMBER_CELL) set(data, data.readDoubleLE(6));
      else if (type === RECORD.SHORT_NUMBER_CELL) set(data, shortNumber(data.readInt32LE(6)));
      else if (UNREAD_CELLS.has(type)) throw new Error(`xls: sheet ${name} has ${UNREAD_CELLS.get(type)}, which is not supported`);
    }
    sheets.set(name, rows);
  }
  return sheets;
}
