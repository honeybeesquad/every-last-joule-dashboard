import { createHash } from "node:crypto";

/**
 * The site's Content Security Policy, added to every built page by
 * scripts/build/add-csp.ts.
 *
 * Every script the site runs is its own: files under this origin, and the few
 * inline scripts Framework writes into each page. The policy allows the first
 * by origin and the second by SHA-256, so an inline handler or script that
 * reaches a page some other way (through a feed's text, say) does not run.
 *
 * It is a <meta> tag and not a header because the inline scripts name hashed
 * files: they differ from page to page and from build to build. A <meta>
 * policy cannot stop other sites framing a page, so vercel.json sends that
 * part (frame-ancestors) as a header.
 *
 * Styles allow inline: the brand mark and the charts carry style attributes.
 */
export const CSP_DIRECTIVES: Record<string, string[]> = {
  "default-src": ["'self'"],
  "script-src": ["'self'"],
  "style-src": ["'self'", "'unsafe-inline'"],
  "img-src": ["'self'", "data:", "blob:"],
  "font-src": ["'self'"],
  "connect-src": ["'self'"],
  "object-src": ["'none'"],
  "base-uri": ["'self'"],
  "form-action": ["'self'"],
};

const SCRIPT = /<script\b([^>]*)>([\s\S]*?)<\/script>/gi;
/** Types a browser runs. Anything else (application/json, say) is data. */
const RUNS = /^(?:|module|text\/javascript|application\/javascript)$/i;

/** The CSP source for one inline script: the hash of its exact text. */
export function scriptHash(code: string): string {
  return `'sha256-${createHash("sha256").update(code, "utf8").digest("base64")}'`;
}

/** The hashes of a page's inline scripts, each once, in page order. */
export function inlineScriptHashes(html: string): string[] {
  const hashes = [...html.matchAll(SCRIPT)]
    .filter(([, attrs]) => !/\bsrc\s*=/i.test(attrs))
    .filter(([, attrs]) => RUNS.test(/\btype\s*=\s*["']?([^"'\s>]*)/i.exec(attrs)?.[1] ?? ""))
    .map(([, , code]) => scriptHash(code));
  return [...new Set(hashes)];
}

/** The policy for a page, as one line. */
export function policyFor(html: string): string {
  const directives = { ...CSP_DIRECTIVES, "script-src": [...CSP_DIRECTIVES["script-src"], ...inlineScriptHashes(html)] };
  return Object.entries(directives).map(([name, sources]) => `${name} ${sources.join(" ")}`).join("; ");
}

const CHARSET = /<meta charset="utf-8">/i;
const EXISTING = /\n?<meta http-equiv="Content-Security-Policy"[^>]*>/gi;

/**
 * The page with its policy in place. It goes straight after the charset, ahead
 * of every script and preload, because a <meta> policy governs only what
 * follows it. Running it twice changes nothing.
 */
export function withCsp(html: string): string {
  const page = html.replace(EXISTING, "");
  if (!CHARSET.test(page)) throw new Error('no <meta charset="utf-8"> to put the policy after');
  const before = page.slice(0, page.search(CHARSET));
  if (/<(?:script|link|style)\b/i.test(before)) throw new Error("something loads before the policy could apply");
  return page.replace(CHARSET, (charset) => `${charset}\n<meta http-equiv="Content-Security-Policy" content="${policyFor(page)}">`);
}
