/**
 * The inline <head> script that sets the colour mode before style.css loads.
 *
 * observablehq.config.ts puts it in `head:` ahead of the stylesheet link: the
 * head config is the only place Framework guarantees script-before-CSS order,
 * and running first is what keeps the page (and the loading screen's lockup)
 * from flashing another mode.
 *
 * Rules (C2 redesign, 2026-12-17; docs/superpowers/plans/2026-12-17-c2-redesign.md):
 *   - Every page is "dark". The site has one look now; the light (Almanac)
 *     mode and its switch are retired. A choice stored by the old switch
 *     ("light" | "dark" in localStorage["elj-theme"], or the older picker's
 *     "sunfire" / "deepcurrent") is ignored and left where it is.
 *   - /embed/ pages get "embed": src/embed/globe.md is the figure the DARI
 *     paper iframes, and its look is part of that published artefact (the
 *     embed block in style.css). Pinning it here, not only in the page's own
 *     script, means it never paints a mode first. It does not follow the OS.
 *
 * It is a string rather than a function so that what is tested
 * (tests/theme-boot.test.ts evaluates this exact text) is byte for byte what
 * ships. ES5 on purpose: it runs before anything else on every page.
 */
export const THEME_STORAGE_KEY = "elj-theme";

export const THEME_BOOT_SCRIPT = `(function(){
var d=document.documentElement;
if(/^\\/embed\\//.test(location.pathname)){d.setAttribute("data-theme","embed");return;}
d.setAttribute("data-theme","dark");
}());`;
