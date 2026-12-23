import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { inlineScriptHashes, policyFor, scriptHash, withCsp } from "../src/lib/csp";

const page = (body = "", head = "") =>
  `<!DOCTYPE html>\n<html>\n<head>\n<meta charset="utf-8">\n<title>t</title>\n${head}</head>\n<body>${body}</body></html>`;

describe("the Content Security Policy", () => {
  it("hashes a script the way browsers do", () => {
    // The example in the CSP specification.
    expect(scriptHash("alert('Hello, world.');")).toBe("'sha256-qznLcsROx4GACP2dm0UCKCzCG+HiZ1guq6ZZDob/Tng='");
  });

  it("covers every inline script once, and skips files and data", () => {
    const html = page(
      `<script type="module">b\n</script><script src="./x.js"></script><script type="application/json">{}</script>`,
      `<script>a</script><script>a</script>`,
    );
    expect(inlineScriptHashes(html)).toEqual([scriptHash("a"), scriptHash("b\n")]);
  });

  it("never allows inline scripts or eval in general", () => {
    const scriptSrc = policyFor(page("<script>a</script>")).split("; ").find((d) => d.startsWith("script-src"))!;
    expect(scriptSrc).toBe(`script-src 'self' ${scriptHash("a")}`);
    expect(scriptSrc).not.toMatch(/unsafe|https?:|\*/);
  });

  it("goes ahead of everything that loads", () => {
    const html = withCsp(page("", `<link rel="modulepreload" href="./a.js"><script>a</script>`));
    const at = html.indexOf('<meta http-equiv="Content-Security-Policy"');
    expect(at).toBeGreaterThan(html.indexOf('<meta charset="utf-8">'));
    expect(at).toBeLessThan(html.indexOf("<link"));
    expect(at).toBeLessThan(html.indexOf("<script"));
  });

  it("gives the same page when it runs twice", () => {
    const once = withCsp(page("<script>a</script>"));
    expect(withCsp(once)).toBe(once);
  });

  it("fails the build rather than ship a page it cannot protect", () => {
    expect(() => withCsp("<html><head><title>t</title></head></html>")).toThrow(/charset/);
    expect(() => withCsp('<html><head><link rel="preload" href="x"><meta charset="utf-8"></head></html>')).toThrow(/before/);
  });
});

describe("the headers in vercel.json", () => {
  const { headers } = JSON.parse(readFileSync(join(__dirname, "../vercel.json"), "utf8")) as {
    headers: Array<{ source: string; headers: Array<{ key: string; value: string }> }>;
  };
  const sent = (path: string) => Object.fromEntries(
    headers.filter(({ source }) => new RegExp(`^${source}$`).test(path))
      .flatMap((rule) => rule.headers.map(({ key, value }) => [key, value])));

  it("stops other sites framing every page except the embed", () => {
    for (const path of ["/", "/regions", "/region/spp-wind", "/embedded"]) {
      expect(sent(path)["Content-Security-Policy"], path).toBe("frame-ancestors 'self'");
      expect(sent(path)["X-Frame-Options"], path).toBe("SAMEORIGIN");
    }
    // The DARI paper frames this one.
    expect(sent("/embed/globe")["Content-Security-Policy"]).toBeUndefined();
    expect(sent("/embed/globe")["X-Frame-Options"]).toBeUndefined();
  });

  it("sends the rest everywhere", () => {
    for (const path of ["/", "/embed/globe", "/_file/data/x.json"]) {
      expect(sent(path)["X-Content-Type-Options"], path).toBe("nosniff");
      expect(sent(path)["Referrer-Policy"], path).toBe("strict-origin-when-cross-origin");
    }
  });
});
