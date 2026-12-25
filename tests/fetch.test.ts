/**
 * src/lib/fetch.ts's per-request timeout. LOADER_FETCH_TIMEOUT_MS=0 used to
 * reach setTimeout(abort, 0), which aborted every request on the default
 * timeout at once. It now means no timeout, as 0 means off for
 * LOADER_DEADLINE_MS and LOADER_HARD_CAP_MS.
 *
 * And the credential in a keyed URL. fetch.ts quotes the request URL in its
 * error messages, and a keyed API takes its credential in the query string
 * (EIA api_key, ENTSO-E securityToken, KPX serviceKey), so those messages
 * reached the public build log and, from the South Korea loader, a served
 * sourceNote. They now carry the URL through redactUrl, and an error that
 * fetch itself raises with the URL in it is rebuilt the same way.
 */
import { createServer, type IncomingMessage, type RequestOptions, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { inspect } from "node:util";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import {
  abortInflightFetches,
  DEFAULT_TIMEOUT_MS,
  fetchBytes,
  fetchHttp1Bytes,
  fetchJSON,
  fetchText,
  plainStatusText,
  redactUrl,
  resetFetchDeadlineForTests,
} from "../src/lib/fetch.js";
import { isNotFoundError } from "../src/lib/japan-area-csv.js";
import { MAX_TIMER_MS } from "../src/lib/loader-deadline.js";

// fetchHttp1Bytes dials port 443 over TLS and ignores the URL's own port, so a
// local server cannot answer it. Its node:https request is pointed at the local
// server over plain HTTP instead: real sockets, and real status and timeout
// handling, with only TLS left out.
const local = vi.hoisted(() => ({ port: 0 }));
vi.mock("node:https", async (importOriginal) => {
  const actual = await importOriginal<typeof import("node:https")>();
  const { request } = await import("node:http");
  return {
    ...actual,
    request: (options: RequestOptions, callback: (res: IncomingMessage) => void) =>
      request({ ...options, hostname: "127.0.0.1", port: local.port, agent: false }, callback),
  };
});

// Dummy credentials, one per keyed API the loaders call.
const EIA_KEY = "test-dummy-eia-key";
const ENTSOE_TOKEN = "test-dummy-entsoe-token";
const KPX_KEY = "test-dummy-kpx-service-key";

let server: Server;
let baseUrl: string;
let slowUrl: string;
const statusRequests: string[] = [];

beforeAll(async () => {
  // /status/<code> answers at once with that status, and is counted. Any other
  // path answers after 150 ms: slower than an immediate abort, well inside any
  // real timeout.
  server = createServer((req, res) => {
    // /refused/<body> answers 403 with that body as JSON, as the EIA refuses a key.
    const refusal = /^\/refused\/([^?]*)/.exec(req.url ?? "")?.[1];
    if (refusal !== undefined) {
      res.writeHead(403, { "content-type": "application/json; charset=utf-8" });
      res.end(decodeURIComponent(refusal));
      return;
    }
    const status = /^\/status\/(\d{3})/.exec(req.url ?? "")?.[1];
    if (status) {
      statusRequests.push(req.url ?? "");
      res.statusCode = Number(status);
      res.end("refused");
      return;
    }
    setTimeout(() => res.end("slow but fine"), 150);
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  local.port = (server.address() as AddressInfo).port;
  baseUrl = `http://127.0.0.1:${local.port}`;
  slowUrl = `${baseUrl}/`;
});
afterAll(() => new Promise<void>((resolve) => server.close(() => resolve())));

beforeEach(() => resetFetchDeadlineForTests());
afterEach(() => {
  vi.unstubAllEnvs();
});

describe("LOADER_FETCH_TIMEOUT_MS", () => {
  it("means no per-request timeout when it is 0", async () => {
    vi.stubEnv("LOADER_FETCH_TIMEOUT_MS", "0");
    expect(DEFAULT_TIMEOUT_MS()).toBe(0);
    await expect(fetchText(slowUrl, { retries: 0 })).resolves.toBe("slow but fine");
  });

  it("still times a request out when it is a number of ms", async () => {
    vi.stubEnv("LOADER_FETCH_TIMEOUT_MS", "50");
    await expect(fetchText(slowUrl, { retries: 0 })).rejects.toThrow(/abort/i);
  });

  it("reads a blank value as unset, and cuts one too long for setTimeout", () => {
    expect(DEFAULT_TIMEOUT_MS()).toBe(30_000);
    vi.stubEnv("LOADER_FETCH_TIMEOUT_MS", " ");
    expect(DEFAULT_TIMEOUT_MS()).toBe(30_000);
    vi.stubEnv("LOADER_FETCH_TIMEOUT_MS", "1e10");
    expect(DEFAULT_TIMEOUT_MS()).toBe(MAX_TIMER_MS);
  });
});

describe("a call's own timeoutMs", () => {
  it("means no timeout when it is 0", async () => {
    await expect(fetchText(slowUrl, { retries: 0, timeoutMs: 0 })).resolves.toBe("slow but fine");
  });

  it("does not fire at once when it is too long for setTimeout", async () => {
    await expect(fetchText(slowUrl, { retries: 0, timeoutMs: 1e10 })).resolves.toBe("slow but fine");
  });
});

describe("a call's retryTimeouts: false", () => {
  it("tries again after an error, and not after a timeout", async () => {
    const calls = vi.spyOn(globalThis, "fetch");
    const opts = { retries: 2, backoffBaseMs: 1, retryTimeouts: false };
    await expect(fetchText(`${baseUrl}/status/503`, opts)).rejects.toThrow(/HTTP 503/);
    expect(calls).toHaveBeenCalledTimes(3);
    await expect(fetchText(slowUrl, { ...opts, timeoutMs: 20 })).rejects.toThrow(/abort/i);
    expect(calls).toHaveBeenCalledTimes(4);
    calls.mockRestore();
  });
});

describe("redactUrl", () => {
  const url = (param: string) =>
    `https://api.test/v2/data?frequency=hourly&${param}&facets%5Brespondent%5D%5B%5D=ERCO`;

  it.each(["api_key", "apikey", "securityToken", "serviceKey", "token", "key"])(
    "masks the value of %s and leaves the rest of the URL as it was",
    (name) => {
      expect(redactUrl(url(`${name}=test-dummy-value`))).toBe(url(`${name}=REDACTED`));
    },
  );

  it.each(["API_KEY", "ApiKey", "SECURITYTOKEN", "ServiceKey", "api-key"])(
    "matches %s without regard to case",
    (name) => {
      expect(redactUrl(url(`${name}=test-dummy-value`))).toBe(url(`${name}=REDACTED`));
    },
  );

  it.each(["access_token", "subscription-key", "client_secret", "password"])(
    "masks %s too: a name ending in key, token, secret or password",
    (name) => {
      expect(redactUrl(url(`${name}=test-dummy-value`))).toBe(url(`${name}=REDACTED`));
    },
  );

  it("masks a credential first, last, or among other credentials", () => {
    expect(redactUrl("https://x.test/a?api_key=test-dummy-1&b=2")).toBe("https://x.test/a?api_key=REDACTED&b=2");
    expect(redactUrl("https://x.test/a?b=2&api_key=test-dummy-1")).toBe("https://x.test/a?b=2&api_key=REDACTED");
    expect(redactUrl("https://x.test/a?token=test-dummy-1&b=2&securityToken=test-dummy-2")).toBe(
      "https://x.test/a?token=REDACTED&b=2&securityToken=REDACTED",
    );
  });

  it("masks the whole value, up to the next & or #", () => {
    // data.go.kr service keys are percent-encoded base64, with its = padding.
    expect(redactUrl("https://x.test/a?serviceKey=test-dummy%2Bkey%3D%3D==/x?y&pageNo=1#top")).toBe(
      "https://x.test/a?serviceKey=REDACTED&pageNo=1#top",
    );
    expect(redactUrl("https://x.test/a?b=2&api_key=test-dummy-1#top")).toBe("https://x.test/a?b=2&api_key=REDACTED#top");
    // A space is not a URL character. A value holding one is masked whole, not cut at it.
    expect(redactUrl("https://x.test/a?api_key=test-dummy one two&b=2")).toBe("https://x.test/a?api_key=REDACTED&b=2");
  });

  it("leaves other names, empty values, the path and URLs without a query alone", () => {
    const untouched = [
      "https://x.test/a?keyword=solar&respondent=ERCO&periodStart=202609300000",
      "https://x.test/a?api_key=&b=2",
      "https://x.test/key=abc/token=def",
      "https://x.test/a",
      "",
    ];
    for (const u of untouched) expect(redactUrl(u)).toBe(u);
  });

  it("reads a long run of ? or & in linear time", () => {
    // With ? allowed inside a name, 100,000 of them took seconds: each one started a match that scanned the rest.
    for (const run of ["?", "&"]) {
      const long = `https://x.test/a${run.repeat(100_000)}b`;
      const started = performance.now();
      expect(redactUrl(long)).toBe(long);
      expect(performance.now() - started).toBeLessThan(1000);
    }
  });

  it("is idempotent and takes a URL object", () => {
    const once = redactUrl(`https://x.test/a?api_key=${EIA_KEY}&b=2`);
    expect(redactUrl(once)).toBe(once);
    expect(redactUrl(new URL(`https://x.test/a?securityToken=${ENTSOE_TOKEN}`))).toBe(
      "https://x.test/a?securityToken=REDACTED",
    );
  });
});

/** The Error a call rejects with; the assertions read its message and its stack. */
async function failureOf(call: Promise<unknown>): Promise<Error> {
  try {
    await call;
  } catch (err) {
    if (err instanceof Error) return err;
    throw err;
  }
  throw new Error("expected the call to reject");
}

describe("error messages quote the URL without its credential", () => {
  it.each([
    ["fetchJSON", fetchJSON],
    ["fetchText", fetchText],
    ["fetchBytes", fetchBytes],
  ])("%s, on an HTTP error", async (_name, fetcher) => {
    const err = await failureOf(
      fetcher(`${baseUrl}/status/403?api_key=${EIA_KEY}&frequency=hourly`, { retries: 0 }),
    );
    expect(err.message).toBe(`HTTP 403 Forbidden for ${baseUrl}/status/403?api_key=REDACTED&frequency=hourly`);
    expect(err.stack).not.toContain(EIA_KEY);
  });

  it("once retries are spent: three attempts, and the error after the last one is redacted", async () => {
    const before = statusRequests.length;
    const err = await failureOf(
      fetchJSON(`${baseUrl}/status/500?securityToken=${ENTSOE_TOKEN}`, { retries: 2, backoffBaseMs: 1 }),
    );
    expect(statusRequests.length - before).toBe(3);
    expect(err.message).toBe(`HTTP 500 Internal Server Error for ${baseUrl}/status/500?securityToken=REDACTED`);
  });

  it("fetch skipped, once the loader's deadline has stopped fetching", async () => {
    abortInflightFetches("loader deadline 180s");
    const err = await failureOf(
      fetchJSON(`https://api.entsoe.test/api?securityToken=${ENTSOE_TOKEN}&documentType=A75`),
    );
    expect(err.message).toBe(
      "fetch skipped: loader deadline 180s (https://api.entsoe.test/api?securityToken=REDACTED&documentType=A75)",
    );
    expect(err.stack).not.toContain(ENTSOE_TOKEN);
  });

  describe("fetchHttp1Bytes", () => {
    it("on an HTTP error", async () => {
      const err = await failureOf(
        fetchHttp1Bytes(`https://kpx.test/status/503?serviceKey=${KPX_KEY}&ymd=20260930`, 2000),
      );
      expect(err.message).toBe("HTTP 503 for https://kpx.test/status/503?serviceKey=REDACTED&ymd=20260930");
      expect(err.stack).not.toContain(KPX_KEY);
    });

    it("keeps the 'HTTP 404 ' prefix that isNotFoundError reads, and only for a 404", async () => {
      const missing = await failureOf(fetchHttp1Bytes(`https://kpx.test/status/404?serviceKey=${KPX_KEY}`, 2000));
      expect(missing.message).toBe("HTTP 404 for https://kpx.test/status/404?serviceKey=REDACTED");
      expect(isNotFoundError(missing)).toBe(true);
      const refused = await failureOf(fetchHttp1Bytes(`https://kpx.test/status/403?serviceKey=${KPX_KEY}`, 2000));
      expect(isNotFoundError(refused)).toBe(false);
    });

    it("on a timeout", async () => {
      const err = await failureOf(fetchHttp1Bytes(`https://kpx.test/slow?serviceKey=${KPX_KEY}`, 40));
      expect(err.message).toBe("timeout after 40ms for https://kpx.test/slow?serviceKey=REDACTED");
      expect(err.stack).not.toContain(KPX_KEY);
    });
  });
});

describe("an error fetch itself raises with the URL in it", () => {
  it("is rebuilt with the URL through redactUrl: a base constant that came out undefined", async () => {
    const err = await failureOf(fetchJSON(`undefined?api_key=${EIA_KEY}&frequency=hourly`, { retries: 0 }));
    expect(err.name).toBe("TypeError");
    expect(err.message).toContain("undefined?api_key=REDACTED&frequency=hourly");
    // The message, the stack, and any cause that would hold the URL too.
    expect(inspect(err, { depth: 6 })).not.toContain(EIA_KEY);
  });

  it("is kept as it was when the URL has no credential to mask", async () => {
    const err = await failureOf(fetchJSON("undefined?frequency=hourly", { retries: 0 }));
    expect(err.name).toBe("TypeError");
    expect(err.cause).toBeInstanceOf(Error); // a rebuilt error would have none
  });

  it("leaves a network failure alone, cause included", async () => {
    // A port nothing listens on, so the connection is refused.
    const closed = createServer();
    await new Promise<void>((resolve) => closed.listen(0, "127.0.0.1", resolve));
    const { port } = closed.address() as AddressInfo;
    await new Promise<void>((resolve) => closed.close(() => resolve()));

    const err = await failureOf(fetchJSON(`http://127.0.0.1:${port}/x?api_key=${EIA_KEY}`, { retries: 0 }));
    expect(err.cause).toBeInstanceOf(Error);
    expect(inspect(err, { depth: 6 })).not.toContain(EIA_KEY);
  });
});

// The EIA answers 403 to a wrong key, to a missing one and to a client it will
// not serve. Only the first two come with a code.
describe("the API's own error code in an error message", () => {
  const refusedWith = (body: string) =>
    failureOf(fetchJSON(`${baseUrl}/refused/${encodeURIComponent(body)}?api_key=${EIA_KEY}`, { retries: 0 }));
  const plain = (body: string) => `HTTP 403 Forbidden for ${baseUrl}/refused/${encodeURIComponent(body)}?api_key=REDACTED`;

  it("follows the status text", async () => {
    const body = JSON.stringify({ error: { code: "API_KEY_INVALID", message: "An invalid api_key was supplied." } });
    const err = await refusedWith(body);
    expect(err.message).toBe(plain(body).replace("Forbidden", "Forbidden (API_KEY_INVALID)"));
  });

  it.each([
    ["is not a short constant", '{"error":{"code":"<b>no</b>"}}'],
    ["is too long", `{"error":{"code":"${"A".repeat(41)}"}}`],
    ["is a number", '{"error":{"code":403}}'],
    ["is missing", '{"error":"denied"}'],
    ["is in a body that is null", "null"],
    ["is in a body that is not JSON after all", "<html>"],
    ["is in an empty body", ""],
  ])("is left out when it %s", async (_why, body) => {
    expect((await refusedWith(body)).message).toBe(plain(body));
  });

  it("is left out when the reply does not say it is JSON", async () => {
    vi.stubGlobal("fetch", async () =>
      new Response('{"error":{"code":"API_KEY_INVALID"}}', {
        status: 403,
        statusText: "Forbidden",
        headers: { "content-type": "text/html" },
      }),
    );
    try {
      const err = await failureOf(fetchJSON("https://eia.test/x", { retries: 0 }));
      expect(err.message).toBe("HTTP 403 Forbidden for https://eia.test/x");
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("never quotes the rest of the body, which can repeat the key", async () => {
    const body = JSON.stringify({ error: { code: "API_KEY_INVALID", message: "bad key: PLACEHOLDER" } });
    vi.stubGlobal("fetch", async () =>
      new Response(body.replace("PLACEHOLDER", EIA_KEY), {
        status: 403,
        statusText: "Forbidden",
        headers: { "content-type": "application/json" },
      }),
    );
    try {
      const err = await failureOf(fetchJSON(`https://eia.test/x?api_key=${EIA_KEY}`, { retries: 0 }));
      expect(err.message).toBe("HTTP 403 Forbidden (API_KEY_INVALID) for https://eia.test/x?api_key=REDACTED");
      expect(inspect(err, { depth: 6 })).not.toContain(EIA_KEY);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("waits for the body no longer than the request may take", async () => {
    vi.stubGlobal("fetch", async (_url: string, init: RequestInit) =>
      new Response(
        new ReadableStream({
          start(stream) {
            stream.enqueue(new TextEncoder().encode('{"error":'));
            init.signal?.addEventListener("abort", () => stream.error(new Error("aborted")));
          },
        }),
        { status: 403, statusText: "Forbidden", headers: { "content-type": "application/json" } },
      ),
    );
    try {
      const err = await failureOf(fetchJSON("https://eia.test/x", { retries: 0, timeoutMs: 40 }));
      expect(err.message).toBe("HTTP 403 Forbidden for https://eia.test/x");
    } finally {
      vi.unstubAllGlobals();
    }
  });
});

// A loader that falls back quotes this module's error message in the note the
// region card shows, and the server chooses its own status text.
describe("the server's status text in an error message", () => {
  it("keeps ordinary status text as it is", () => {
    for (const phrase of ["Not Found", "Forbidden", "Service Unavailable", "Non-Authoritative Information", ""]) {
      expect(plainStatusText(phrase)).toBe(phrase);
    }
  });

  it("keeps only plain characters, on one short line", () => {
    expect(plainStatusText('<img src="x" onerror=\'go()\'>')).toBe("img src x onerror go()");
    expect(plainStatusText("a\tb\u2028c&amp;d")).toBe("a b c amp d");
    expect(plainStatusText("x".repeat(200))).toHaveLength(60);
  });

  it("does so in the error fetchText throws", async () => {
    const { createServer: tcp } = await import("node:net");
    const server = tcp((socket) => {
      socket.once("data", () => socket.end("HTTP/1.1 500 <b>Broken</b>\r\ncontent-length: 0\r\nconnection: close\r\n\r\n"));
      socket.on("error", () => {});
    });
    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
    const { port } = server.address() as AddressInfo;
    try {
      await expect(fetchText(`http://127.0.0.1:${port}/`, { retries: 0 }))
        .rejects.toThrow(`HTTP 500 b Broken /b for http://127.0.0.1:${port}/`);
    } finally {
      server.close();
    }
  });
});
