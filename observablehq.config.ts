import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

import { markStillHtml } from "./scripts/lib/brand-mark.js";
import { REGIONS } from "./src/lib/regions.js";
import { datasetVersionFromCitation, siteHeaderHTML } from "./src/lib/site-header.js";
import { THEME_BOOT_SCRIPT } from "./src/lib/theme-boot.js";

const fontFiles = readdirSync(join("src", "fonts"))
  .filter((file) => file.endsWith(".ttf") || file.endsWith(".woff2"))
  .map((file) => `/fonts/${file}`);

// One `/region/<id>` route per canonical region, rendered by the parameterised
// page loader at src/region/[id].md.js. `pages:` below controls navigation,
// not routing — a path only gets built if it comes out of config.paths(), and
// for a parameterised loader that means listing it here.
const regionPaths = REGIONS.map((region) => `/region/${region.id}`);

// Social-share card. The description is the one-line story the card tells
// when the link is pasted into iMessage / Slack / Twitter / LinkedIn etc.
// og:image MUST be an absolute URL per the OG spec for link unfurlers to
// fetch it — relative paths are silently dropped by most platforms.
const SITE_URL = "https://everylastjoule.com";
// Each build draws the picture anew with its own figure, in place of
// src/og-image.png, which has none (scripts/build/publish-share-picture.ts).
// This file is read before the data is there, so the alt text names no figure.
const OG_IMAGE = `${SITE_URL}/og-image.png`;
const OG_TITLE = "Every Last Joule";
// Derived from the roster, never hardcoded: this string said "459 grid
// regions" for as long as the roster happened to be 459 long. The count is a
// COVERAGE claim ("regions tracked"), not a waste claim — some of those
// regions publish no waste at all, which is why the dashboard's lead copy says
// "across N of the M regions we track": N counts published-waste regions only
// (src/lib/waste-status.ts), M is this same REGIONS.length.
const OG_DESCRIPTION =
  `Curtailed, spilled, or zero-priced renewable electricity, from grid operators and regulators across ${REGIONS.length} tracked regions. How much of Bitcoin's hashrate that waste could cover.`;

const socialMeta = [
  `<meta name="description" content="${OG_DESCRIPTION}">`,
  `<meta property="og:type" content="website">`,
  `<meta property="og:url" content="${SITE_URL}/">`,
  `<meta property="og:title" content="${OG_TITLE}">`,
  `<meta property="og:description" content="${OG_DESCRIPTION}">`,
  `<meta property="og:image" content="${OG_IMAGE}">`,
  `<meta property="og:image:width" content="1200">`,
  `<meta property="og:image:height" content="630">`,
  `<meta property="og:image:alt" content="Every Last Joule: how much of the Bitcoin network could run on renewable energy that grids wasted, beside a globe of the losses by region.">`,
  `<meta name="twitter:card" content="summary_large_image">`,
  `<meta name="twitter:title" content="${OG_TITLE}">`,
  `<meta name="twitter:description" content="${OG_DESCRIPTION}">`,
  `<meta name="twitter:image" content="${OG_IMAGE}">`,
].join("");

// The doc pages' header (redesign plan, section 0: the other pages "get the
// new header"): built here so it is in each page's HTML before any script
// runs. The dashboard draws its own (its mark is a generated block in
// src/index.md), and the paper figure (/embed/) has none. The DOI pill reads
// dataset/CITATION.cff; the dashboard's reads the Zenodo loader.
const DATASET_VERSION = datasetVersionFromCitation(readFileSync(join("dataset", "CITATION.cff"), "utf8"));
const HEADER_MARK = markStillHtml(30);
const pageHeader = ({ path }: { path: string }) =>
  path === "/" || path === "/index" || path.startsWith("/embed/")
    ? null
    : siteHeaderHTML({ path, dataset: DATASET_VERSION, markSvg: HEADER_MARK });

export default {
  title: "Every Last Joule",
  root: "src",
  interpreters: {
    ".ts": ["tsx"]
  },
  // Framework only emits a file when its path comes out of config.paths(),
  // and for anything that is not a page or a page loader that means listing
  // it here. og-image.png is referenced only via <meta> tags; robots.txt and
  // sitemap.xml are referenced by nothing at all, which is why they were
  // silently absent from every build until now even though src/robots.txt
  // advertises the sitemap.
  dynamicPaths: [
    ...fontFiles,
    "/og-image.png",
    // Generated brand assets (npm run brand:assets). mark-loop is the page
    // loader's animated mark and mark-still its reduced-motion swap; the
    // avatars are referenced by nothing in the build, and are published so
    // social profiles can be pointed at a URL rather than a re-uploaded file.
    "/brand/mark-loop.svg",
    "/brand/mark-still.svg",
    "/brand/avatar-loop.svg",
    "/brand/avatar-still.svg",
    "/robots.txt",
    "/sitemap.xml",
    ...regionPaths,
  ],
  pages: [
    { name: "Dashboard", path: "/" },
    { name: "Methodology", path: "/methodology" },
    { name: "Paper", path: "/paper" },
    { name: "About", path: "/about" }
  ],
  // The framework's default viewport meta uses `maximum-scale=1` which
  // disables pinch-zoom — bad for accessibility and mobile readability.
  // We emit our own viewport tag later in the head to override it.
  //
  // The inline boot script picks light or dark (src/lib/theme-boot.ts) and
  // must appear before style.css (which contains the [data-theme] rules) to
  // prevent a flash of the wrong mode. Observable Framework hoists
  // front-matter scripts in src/index.md to after stylesheets, so the head
  // config is the only place we can guarantee script-before-CSS ordering.
  head: `<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">${socialMeta}<script>${THEME_BOOT_SCRIPT}</script><link rel="stylesheet" href="./style.css"><script>(function(){var s=document.createElement('script');s.defer=true;s.src='/_vercel/insights/script.js';document.head.appendChild(s);})();</script>`,
  theme: "dark",
  // Left unset, Framework adds a Google Fonts stylesheet for Source Serif 4
  // (plus a preconnect to fonts.gstatic.com) to every page, so each visit
  // sent the visitor's IP address to Google. No page renders in that face:
  // Framework's `body { font: … var(--serif) }` is its only use, and
  // src/style.css sets body's font-family to the self-hosted faces in
  // src/fonts. Keep this empty; add faces there, never from a font CDN.
  globalStylesheets: [],
  header: pageHeader,
  footer: "",
  toc: false,
  sidebar: false
};
