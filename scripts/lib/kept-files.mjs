// Operators' files, kept on disk for the next run.
import fs from "node:fs";
import path from "node:path";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";

/**
 * The body of the file at `url`, or null when the server has no such file. If
 * OPERATOR_FILES_DIR is set, the download is kept there under its own name, and
 * a file that is there is not fetched again.
 */
export async function openKept(url) {
  const dir = process.env.OPERATOR_FILES_DIR;
  const file = dir && path.join(dir, url.split("/").pop());
  if (!file || !fs.existsSync(file)) {
    const res = await fetch(url);
    if (res.status === 404) return null;
    if (!res.ok || !res.body) throw new Error(`HTTP ${res.status} for ${url}`);
    if (!file) return res.body;
    fs.mkdirSync(dir, { recursive: true });
    await pipeline(Readable.fromWeb(res.body), fs.createWriteStream(`${file}.part`));
    fs.renameSync(`${file}.part`, file);
  }
  return Readable.toWeb(fs.createReadStream(file));
}
