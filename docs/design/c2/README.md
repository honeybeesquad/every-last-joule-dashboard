# C2 design reference

The seven boards Simon approved for the C2 redesign, exported from the design canvas on 17 December 2026. The build plan is [`docs/superpowers/plans/2026-12-17-c2-redesign.md`](../../superpowers/plans/2026-12-17-c2-redesign.md).

| Board | Page | Preview |
|---|---|---|
| Home, desktop (1440) | [home-desktop.html](home-desktop.html) | [home-desktop.jpg](home-desktop.jpg) |
| Home, phone (390) | [home-phone.html](home-phone.html) | [home-phone.jpg](home-phone.jpg) |
| Region page, desktop (SPP Wind) | [region-desktop.html](region-desktop.html) | [region-desktop.jpg](region-desktop.jpg) |
| Region page, phone (SPP Wind) | [region-phone.html](region-phone.html) | [region-phone.jpg](region-phone.jpg) |
| Link preview, home (1200×630) | [card-home.html](card-home.html) | [card-home.jpg](card-home.jpg) |
| Link preview, SPP Wind (1200×630) | [card-region.html](card-region.html) | [card-region.jpg](card-region.jpg) |
| Saved image for posts (1080×1350) | [post-home.html](post-home.html) | [post-home.jpg](post-home.jpg) |

- Each page opens in a browser on its own and the globe runs. The phone boards show as a 390px column.
- Each preview is the same board at 1x, rendered with the site's own Schibsted Grotesk and with IBM Plex Mono 400, 500 and 600.
- The figures are the 16 Dec 2026 09:00 UTC snapshot from everylastjoule.com, typed in by hand. The build computes them; copy none into code.
- The globe in these pages is a stand-alone port of G1 written for the canvas, with a fixed sun and its own land lattice. Change `renderG1()` to match its settings (plan, section 1) rather than porting this one.
- The pages load their fonts from Google Fonts; the site serves its own copies from `src/fonts/`.
- The master is the design canvas in Simon's Claude account, which only he can open: https://claude.ai/artifact/QWcyksHV14RVipy87eDdUi

![Home, desktop](home-desktop.jpg)
