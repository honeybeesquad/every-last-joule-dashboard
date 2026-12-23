/**
 * Characters that a paste can leave around a key and that no key starts or
 * ends with: anything outside printable ASCII, which takes in spaces, line
 * breaks, no-break and zero-width spaces, and curly quotes.
 */
const PASTED_EDGES = /^[^\x21-\x7E]+|[^\x21-\x7E]+$/g;

const reported = new Set<string>();

/** Test hook: report every name again. */
export function resetCredentialReportsForTests(): void {
  reported.clear();
}

/**
 * An API key or token from the environment, without what a paste into a
 * settings page can leave around it: spaces, line breaks or a pair of quotes.
 * An API refuses such a value as it refuses a wrong key, and neither place it
 * could be seen shows it: Vercel does not display a sensitive variable, and
 * redactUrl masks it in the log. So the log says when the saved value was
 * cleaned, once per process, without quoting any of it.
 *
 * `undefined` when the variable is unset or nothing is left of it.
 */
export function credentialFromEnv(name: string): string | undefined {
  const saved = process.env[name];
  if (saved === undefined) return undefined;
  const value = saved
    .replace(PASTED_EDGES, "")
    .replace(/^(["'])([^]*)\1$/, "$2")
    .replace(PASTED_EDGES, "");
  if (!value) return undefined;
  if (value !== saved && !reported.has(name)) {
    reported.add(name);
    console.warn(`[credential] ${name} is saved with spaces, line breaks or quotes around it; using it without them`);
  }
  return value;
}
