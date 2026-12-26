import { deflateRawSync } from "node:zlib";

export interface ZipEntry {
  name: string;
  data: string | Uint8Array;
  /** Leave the bytes as they are (method 0) instead of deflating them. */
  stored?: boolean;
  /** Write the sizes after the data, as a server that streams a ZIP does (bit 3). */
  streamed?: boolean;
  /** Write the sizes and the offset in a ZIP64 extra field of the directory, as some tools do for files of any size. */
  zip64?: boolean;
}

/** A small ZIP for tests. Checksums are left at zero: nothing here reads them. */
export function makeZip(entries: ZipEntry[], comment = ""): Buffer {
  const files: Buffer[] = [];
  const directory: Buffer[] = [];
  let offset = 0;
  for (const { name, data, stored = false, streamed = false, zip64 = false } of entries) {
    const raw = Buffer.from(data as Uint8Array);
    const body = stored ? raw : deflateRawSync(raw);
    const flags = streamed ? 0x8 : 0;
    const nameBytes = Buffer.from(name);

    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(flags, 6);
    local.writeUInt16LE(stored ? 0 : 8, 8);
    if (!streamed) {
      local.writeUInt32LE(body.length, 18);
      local.writeUInt32LE(raw.length, 22);
    }
    local.writeUInt16LE(nameBytes.length, 26);
    const file = [local, nameBytes, body];
    if (streamed) {
      const descriptor = Buffer.alloc(16);
      descriptor.writeUInt32LE(0x08074b50, 0);
      descriptor.writeUInt32LE(body.length, 8);
      descriptor.writeUInt32LE(raw.length, 12);
      file.push(descriptor);
    }

    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE(flags, 8);
    central.writeUInt16LE(stored ? 0 : 8, 10);
    central.writeUInt32LE(body.length, 20);
    central.writeUInt32LE(raw.length, 24);
    central.writeUInt16LE(nameBytes.length, 28);
    central.writeUInt32LE(offset, 42);
    const extra = Buffer.alloc(zip64 ? 40 : 0);
    if (zip64) {
      for (const at of [20, 24, 42]) central.writeUInt32LE(0xffffffff, at);
      central.writeUInt16LE(extra.length, 30);
      // Another tool's field of 8 bytes first, then the ZIP64 field: id 1, 24 bytes.
      extra.writeUInt16LE(0x5455, 0);
      extra.writeUInt16LE(8, 2);
      extra.writeUInt16LE(1, 12);
      extra.writeUInt16LE(24, 14);
      [raw.length, body.length, offset].forEach((value, i) => extra.writeBigUInt64LE(BigInt(value), 16 + i * 8));
    }
    directory.push(central, nameBytes, extra);

    const written = Buffer.concat(file);
    files.push(written);
    offset += written.length;
  }
  const directoryBytes = Buffer.concat(directory);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(entries.length, 8);
  end.writeUInt16LE(entries.length, 10);
  end.writeUInt32LE(directoryBytes.length, 12);
  end.writeUInt32LE(offset, 16);
  end.writeUInt16LE(Buffer.byteLength(comment), 20);
  return Buffer.concat([...files, directoryBytes, end, Buffer.from(comment)]);
}
