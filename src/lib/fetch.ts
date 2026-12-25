import { request as httpsRequest, type RequestOptions as HttpsRequestOptions } from "node:https";

import { MAX_TIMER_MS, msFromEnv } from "./loader-deadline.js";

export interface FetchJSONOptions {
  headers?: Record<string, string>;
  timeoutMs?: number;      // default LOADER_FETCH_TIMEOUT_MS, else 30000; 0 means none
  retries?: number;        // default LOADER_FETCH_RETRIES, else 3
  backoffBaseMs?: number;  // default 1000 (linear backoff)
  retryTimeouts?: boolean; // default true; false: no retry after a timeout, only after an error
  method?: string;
  body?: BodyInit | null;
}

/**
 * Build-time knobs. The pre-build runner (scripts/build/prefetch-loaders.ts)
 * sets these lower than the interactive defaults, because every loader has a
 * last-good snapshot to fall back to and a deploy must not wait on a dead
 * upstream: 30 s × 4 attempts per URL is what turned an ENTSO-E stall into a
 * 46-minute failed build (2026-09-10).
 *
 * LOADER_FETCH_TIMEOUT_MS is read like LOADER_DEADLINE_MS: 0 means no
 * per-request timeout (a request then runs until withFallback's deadline
 * stops it, if that is on), and a blank value means unset.
 */
function envInt(name: string, fallback: number): number {
  const raw = process.env[name];
  if (raw === undefined || raw === "") return fallback;
  const n = Number(raw);
  return Number.isFinite(n) && n >= 0 ? n : fallback;
}
export const DEFAULT_TIMEOUT_MS = () => msFromEnv(process.env.LOADER_FETCH_TIMEOUT_MS, 30000);
export const DEFAULT_RETRIES = () => envInt("LOADER_FETCH_RETRIES", 3);

/**
 * Every in-flight fetch registers its AbortController here so that
 * `abortInflightFetches()` — called by withFallback when a loader hits its
 * wall-clock deadline — can stop the sockets immediately instead of letting
 * them run to their own timeouts. Once tripped, new attempts fail fast.
 */
const inflight = new Set<AbortController>();
let deadlineTripped: string | null = null;

export function abortInflightFetches(reason: string): number {
  deadlineTripped = reason;
  const n = inflight.size;
  for (const c of inflight) c.abort();
  inflight.clear();
  return n;
}

/** Test hook: clear the tripped state between cases. */
export function resetFetchDeadlineForTests(): void {
  deadlineTripped = null;
  inflight.clear();
}

/**
 * A query parameter whose value is a credential: its name, compared without
 * case, ends in key, token, secret or password. That takes in every keyed API
 * the loaders call (EIA `api_key`, ENTSO-E `securityToken`, KPX `serviceKey`)
 * and the usual others (`access_token`, `subscription-key`, `client_secret`).
 * The value runs to the next `&` or `#`, whitespace or not, so a malformed one
 * is masked whole. An empty value has nothing to mask. A name stops at `?` as
 * well as `&`: `?` starts a match too, so a long run of them would otherwise be
 * scanned once per `?`, which is quadratic.
 */
const CREDENTIAL_PARAM = /([?&][^=&#?\s]*(?:key|token|secret|password)=)[^&#]+/gi;

/**
 * `url` with the value of each credential query parameter replaced by
 * REDACTED, for an error message or a log line. A keyed API takes its
 * credential in the query string, and a failing loader's message reaches the
 * build log, which is public, and from the South Korea loader a served
 * sourceNote. The rest of the URL is left as it was. Only the query string is
 * read: a credential in the path or in `user:pass@` is not masked, nor is one
 * under a name outside CREDENTIAL_PARAM (`appid`, `auth`, `sig`), one in a `;`
 * separated parameter or one percent-encoded. Add the name to CREDENTIAL_PARAM
 * when a loader's API uses one.
 */
export function redactUrl(url: string | URL): string {
  return String(url).replace(CREDENTIAL_PARAM, "$1REDACTED");
}

/**
 * The server chooses its status text, and a loader that falls back quotes this
 * module's error message in the note the region card shows. Keep letters,
 * digits and plain punctuation, on one short line.
 */
export function plainStatusText(statusText: string): string {
  return statusText.replace(/[^A-Za-z0-9 .,()/-]+/g, " ").replace(/ +/g, " ").trim().slice(0, 60).trimEnd();
}

/**
 * The code a JSON API gives with a refusal, as `{"error": {"code": ...}}`. The
 * EIA answers 403 to a wrong key (API_KEY_INVALID), to a missing one
 * (API_KEY_MISSING) and, with an HTML page and no code, to a client it will not
 * serve, so the status alone does not say what to fix. Only a short constant is
 * kept, because the server writes the body and the result goes where the status
 * text does. "" for any other body.
 */
async function refusalCode(res: Response): Promise<string> {
  try {
    if (!/\bjson\b/i.test(res.headers.get("content-type") ?? "")) return "";
    const code: unknown = (await res.json())?.error?.code;
    return typeof code === "string" && /^[A-Z][A-Z0-9_]{2,39}$/.test(code) ? code : "";
  } catch {
    return "";
  }
}

/**
 * `fetch` quotes the URL itself, whole, when it cannot make a request of one
 * ("Failed to parse URL from <url>": a base constant that came out undefined,
 * say), which puts the key back in the message. Such an error is replaced by one
 * with the same message and name, the URL through redactUrl, and no cause (the
 * cause holds the URL too). Any other error is kept as it is, so a network
 * failure keeps its cause, and so is one for a URL with nothing to mask.
 */
function redactQuotedUrl(err: unknown, url: string): unknown {
  const shown = redactUrl(url);
  if (shown === url || !(err instanceof Error) || !err.message.includes(url)) return err;
  const redacted = new Error(err.message.split(url).join(shown));
  redacted.name = err.name;
  return redacted;
}

async function withRetries<T>(
  url: string,
  opts: FetchJSONOptions,
  read: (res: Response) => Promise<T>,
): Promise<T> {
  const {
    headers = {},
    timeoutMs = DEFAULT_TIMEOUT_MS(),
    retries = DEFAULT_RETRIES(),
    backoffBaseMs = 1000,
    retryTimeouts = true,
    method = "GET",
    body,
  } = opts;

  let lastErr: unknown;
  for (let attempt = 0; attempt <= retries; attempt++) {
    if (deadlineTripped) throw new Error(`fetch skipped: ${deadlineTripped} (${redactUrl(url)})`);
    const controller = new AbortController();
    inflight.add(controller);
    // 0 means no timeout; setTimeout(…, 0) would abort every request at once.
    const timer = timeoutMs > 0 ? setTimeout(() => controller.abort(), Math.min(timeoutMs, MAX_TIMER_MS)) : undefined;
    try {
      const res = await fetch(url, { method, headers, body, signal: controller.signal });
      if (!res.ok) {
        const code = await refusalCode(res);
        const said = [`HTTP ${res.status}`, plainStatusText(res.statusText), code && `(${code})`].filter(Boolean).join(" ");
        throw new Error(`${said} for ${redactUrl(url)}`);
      }
      const data = await read(res);
      return data;
    } catch (err) {
      lastErr = redactQuotedUrl(err, url);
      if (deadlineTripped || (controller.signal.aborted && !retryTimeouts)) break;
      if (attempt < retries) {
        await new Promise((r) => setTimeout(r, backoffBaseMs * (attempt + 1)));
      }
    } finally {
      clearTimeout(timer);
      inflight.delete(controller);
    }
  }
  throw lastErr instanceof Error ? lastErr : new Error(String(lastErr));
}

/** Fetch JSON with retries and linear backoff. Throws if all retries fail. */
export async function fetchJSON<T = unknown>(url: string, opts: FetchJSONOptions = {}): Promise<T> {
  return withRetries(url, opts, (res) => res.json() as Promise<T>);
}

/** Fetch CSV/XML/HTML as text with retries. */
export async function fetchText(url: string, opts: FetchJSONOptions = {}): Promise<string> {
  return withRetries(url, opts, (res) => res.text());
}

/** Fetch a binary body (ZIP, PDF) with retries. */
export async function fetchBytes(url: string, opts: FetchJSONOptions = {}): Promise<Uint8Array> {
  return withRetries(url, opts, async (res) => new Uint8Array(await res.arrayBuffer()));
}

/**
 * Fetch a URL via `node:https` forcing HTTP/1.1 via ALPN with a browser-style
 * TLS fingerprint. Used for Japanese utility portals that use Scutum WAF or
 * similar that reject Node's default undici/HTTP2 ClientHello.
 *
 * Accepts TLS 1.2 + CHACHA20-first cipher list + http/1.1 ALPN (same profile
 * as curl's default). Returns the response body as `Uint8Array`; non-2xx maps
 * to a thrown Error.
 */
export function fetchHttp1Bytes(url: string, timeoutMs: number): Promise<Uint8Array> {
  return new Promise((resolve, reject) => {
    const u = new URL(url);
    const opts: HttpsRequestOptions & {
      ALPNProtocols?: string[];
      minVersion?: string;
      maxVersion?: string;
      ciphers?: string;
      ecdhCurve?: string;
    } = {
      hostname: u.hostname,
      path: u.pathname + u.search,
      method: "GET",
      ALPNProtocols: ["http/1.1"],
      minVersion: "TLSv1.2",
      maxVersion: "TLSv1.2",
      ciphers: [
        "ECDHE-ECDSA-CHACHA20-POLY1305",
        "ECDHE-RSA-CHACHA20-POLY1305",
        "ECDHE-ECDSA-AES128-GCM-SHA256",
        "ECDHE-RSA-AES128-GCM-SHA256",
        "ECDHE-ECDSA-AES256-GCM-SHA384",
        "ECDHE-RSA-AES256-GCM-SHA384",
      ].join(":"),
      ecdhCurve: "X25519:prime256v1:secp384r1",
      headers: {
        "User-Agent":
          "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Safari/537.36",
        Accept: "text/csv,*/*",
        "Accept-Language": "en-US,en;q=0.9",
      },
      timeout: timeoutMs,
    };
    const req = httpsRequest(
      opts,
      (res) => {
        if (!res.statusCode || res.statusCode < 200 || res.statusCode >= 300) {
          res.resume();
          reject(new Error(`HTTP ${res.statusCode ?? "?"} for ${redactUrl(url)}`));
          return;
        }
        const chunks: Buffer[] = [];
        res.on("data", (c: Buffer) => chunks.push(c));
        res.on("end", () => {
          const buf = Buffer.concat(chunks);
          resolve(new Uint8Array(buf.buffer, buf.byteOffset, buf.byteLength));
        });
        res.on("error", reject);
      },
    );
    req.on("timeout", () => req.destroy(new Error(`timeout after ${timeoutMs}ms for ${redactUrl(url)}`)));
    req.on("error", reject);
    req.end();
  });
}
