// Operators' files, kept on disk for the next run.
import fs from "node:fs";
import path from "node:path";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";

/**
 * The body of the file at `url`, or null when the server has no such file. If
 * OPERATOR_FILES_DIR is set, the download is kept there under its own name, and
 * is only fetched again when the server has a newer version.
 */
export async function openKept(url) {
  const dir = process.env.OPERATOR_FILES_DIR;
  const file = dir && path.join(dir, url.split("/").pop());
  const headers = file && fs.existsSync(file) ? { "If-Modified-Since": fs.statSync(file).mtime.toUTCString() } : {};
  const res = await fetch(url, { headers });
  if (res.status === 404) return null;
  if (res.status !== 304) {
    if (!res.ok || !res.body) throw new Error(`HTTP ${res.status} for ${url}`);
    if (!file) return res.body;
    fs.mkdirSync(dir, { recursive: true });
    await pipeline(Readable.fromWeb(res.body), fs.createWriteStream(`${file}.part`));
    const modified = res.headers.get("last-modified");
    if (modified) fs.utimesSync(`${file}.part`, new Date(modified), new Date(modified));
    fs.renameSync(`${file}.part`, file);
  }
  return Readable.toWeb(fs.createReadStream(file));
}
