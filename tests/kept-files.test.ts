import { mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { text } from "node:stream/consumers";
import { afterEach, describe, expect, it, vi } from "vitest";
import { openKept } from "../scripts/lib/kept-files.mjs";

const URL_OF_MAY = "https://example.test/cuts/CUTS_2025_05.csv";
const read = async (url: string) => text((await openKept(url)) as never);
const answer = (...responses: Response[]) => {
  const fetch = vi.fn(async () => responses.shift()!);
  vi.stubGlobal("fetch", fetch);
  return fetch;
};

let dir = "";
const keepIn = () => {
  dir = mkdtempSync(join(tmpdir(), "kept-files-"));
  vi.stubEnv("OPERATOR_FILES_DIR", dir);
};

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  if (dir) rmSync(dir, { recursive: true });
  dir = "";
});

describe("an operator's file", () => {
  it("is fetched each time when no folder is given", async () => {
    vi.stubEnv("OPERATOR_FILES_DIR", "");
    const fetch = answer(new Response("a;b"), new Response("a;b"));
    expect(await read(URL_OF_MAY)).toBe("a;b");
    expect(await read(URL_OF_MAY)).toBe("a;b");
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it("is kept under its own name and not fetched again", async () => {
    keepIn();
    const fetch = answer(new Response("a;b"));
    expect(await read(URL_OF_MAY)).toBe("a;b");
    expect(await read(URL_OF_MAY)).toBe("a;b");
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(readFileSync(join(dir, "CUTS_2025_05.csv"), "utf8")).toBe("a;b");
  });

  it("is null when the server has no such file, and an error when it fails", async () => {
    keepIn();
    answer(new Response("", { status: 404 }), new Response("", { status: 503 }));
    expect(await openKept(URL_OF_MAY)).toBeNull();
    await expect(openKept(URL_OF_MAY)).rejects.toThrow("HTTP 503");
    expect(readdirSync(dir)).toEqual([]);
  });

  it("does not leave a part under its name when the download breaks off", async () => {
    keepIn();
    const broken = new ReadableStream({
      start(controller) {
        controller.enqueue(new TextEncoder().encode("a;"));
        controller.error(new Error("connection reset"));
      },
    });
    answer(new Response(broken));
    await expect(openKept(URL_OF_MAY)).rejects.toThrow("connection reset");
    expect(readdirSync(dir)).not.toContain("CUTS_2025_05.csv");
  });
});
