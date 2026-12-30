# Website audit vs the official brief — 30 December 2026

Scope: the brief Deepak sent on 21 Dec 2026 17:08 (sections 1–14) checked against
`main` of `prayagi-store-and-services.github.io`, plus the two things that were
still open from the 21 Dec rebuild: **performance** (§11) and **WCAG 2.2 AA** (§10).

## What this change fixes

| # | Finding | Where | Fix |
| --- | --- | --- | --- |
| 1 | Hero image `assets/editorial.png` was **1.79 MB** and was the LCP element on mobile — 1.96 MB of images on a 2.17 MB page | `index.html` | WebP `srcset` (480w / 768w / 960w, `sizes`) with a 145 KB JPEG fallback; intrinsic `width`/`height` kept; `decoding="async"` |
| 2 | Gallery, poster, QR and logo images had no modern format or responsive candidates | `index.html`, `assets/*.webp` | `<picture>` + WebP for jan-seva poster, voter-drive poster, UPI QR and the gallery hero; lightbox opens the 960w WebP |
| 3 | 14 elements failed WCAG 1.4.3 contrast (axe: serious) — section eyebrows at 4.39:1, Voter-roll field labels at 4.29:1, jobs counts at 3.83:1 | `assets/site-2026.css`, `assets/jobs-feed.css`, inline styles | `.eyebrow` → `#12558f`, `.vr-lab span` → `#55657a`, `.jobs-tab .n` opacity .65 → .85 |
| 4 | `<dl class="file-facts"><dl class="file-facts">` — nested definition list (axe: serious) | `index.html` registered-ID panel | one `<dl>`, `dt`/`dd` groups unchanged |
| 5 | Top information strip sat outside every landmark (axe: moderate, 4 nodes) | `index.html` | strip is now `role="region"` with an accessible name |
| 6 | `LocalBusiness` structured data advertised **`paymentAccepted: "Cash, UPI"`**, which §6 forbids ("do not advertise cash payment") | `index.html` JSON-LD | `"UPI, Google Pay"` — **needs Deepak's OK** if the counter does accept cash |

New guard: `tests/image-weight.test.js` (wired into `.github/workflows/test.yml`)
fails the build if the hero loses its WebP/srcset, any homepage image passes 400 KB,
the duplicate `<dl>` returns, the top strip leaves its landmark, or cash reappears in
the structured data.

## Measured, not claimed

Headless Chrome 159, mobile emulation 390×844 @2×, same machine, same network, cold cache.
Metrics collected over CDP (LCP/CLS via `PerformanceObserver`, bytes from `encodedBodySize`);
accessibility from axe-core 4.10.2 injected into the page.

| Metric | Live before | This branch |
| --- | --- | --- |
| Total transfer (all resources) | 2,174,560 B | 489,736 B |
| Image bytes | 1,960,309 B | 84,150 B |
| Heaviest image | `editorial.png` 1,832,468 B | `editorial-768.webp` 56,938 B |
| Requests | 64 | 58 |
| LCP | 568 ms | 448 ms |
| CLS | 0.023 | 0 |
| axe violations | 3 (contrast 14 nodes, definition-list, region) | **0** |
| Console errors | 0 | 0 |

Lighthouse itself could not be installed in this environment (npm install times out;
tried twice, and the 21 Dec run hit the same wall), so §12's "Lighthouse report" is
replaced by the CDP + axe numbers above. `npx lighthouse <preview-url>` on a normal
machine will produce the score card; the pass targets are 85 / 95 / 95 / 95.

## Brief checklist

| § | Requirement | State |
| --- | --- | --- |
| 2 | Palette, navy/blue/green/orange, Devanagari-safe type | Done (`assets/site-2026.css` tokens match the brief) |
| 3A–3F | Top strip, nav, hero, green booking panel, services grid, about | Done |
| 3G | Announcements with expiry | Done (`content.json` + `assets/event-notice.js`, CMS-managed) |
| 3H | Gallery | Done — but the hero/gallery are still the labelled illustrative image, no real shop photo |
| 3I | Seasonal hours | Done — winter 09:30–14:00 / 16:30–20:00 live, summer in config; season switch in CMS |
| 3J | Social section | Links only (FB, Instagram, X, YouTube, Google review). No live embeds, and the section states that; Threads/Pinterest/Twitch handles still unverified |
| 3K | Searchable FAQ | Done (`assets/faq-data.js`) |
| 3L–3M | Contact/location, footer, privacy/terms | Done (`/privacy.html`, `/terms.html` drafts awaiting owner approval) |
| 4 | Admin panel + CMS | **Partial** — hero, hours, announcements, contact + SEO, audit log, login history, draft/publish. Missing: service manager, gallery manager, FAQ manager, social manager, hero-image upload, public preview |
| 5 | Preserve booking, availability, staff login, tokens, consent, Apps Script | Preserved (tests green) |
| 6 | Privacy, no Aadhaar/PAN collection, consent-gated analytics | Done; cash claim removed here |
| 7 | 360 → 1920, no overflow | Verified in the 21 Dec rebuild; unchanged markup widths |
| 8 | Subtle animation, reduced motion | Done (`prefers-reduced-motion` block in `site-2026.css`) |
| 9 | Titles, canonical, OG/Twitter, sitemap, robots, LocalBusiness, heading order | Done. Service pages are still anchors on one page, not separate crawlable URLs |
| 10 | WCAG 2.2 AA | Homepage now axe-clean. `/admin/`, `/staff/`, `/token/`, `/jobs/`, `/link/` have not had a full audit |
| 11 | Performance targets | This change (see table) |
| 12 | Evidence bundle | This document + `tests/image-weight.test.js` + CI |
| 13 | Branch + PR, no merge without owner OK, free tools only | This PR only; nothing merged |

## Next, in order

1. Merge approval for this PR (Deepak).
2. CMS modules still missing from §4: services, gallery, FAQ, social, hero-image upload, preview.
3. Real shop photographs for the hero and gallery.
4. Owner OK on `/privacy.html` and `/terms.html` drafts.
5. Accessibility pass on the secondary pages (`/admin/`, `/staff/`, `/token/`, `/jobs/`).
6. Confirm the cash line in §6 against how the counter actually takes money.

## Rollback

Revert this branch's single commit and push `main`; GitHub Pages redeploys the previous
`index.html`. No backend, Apps Script, Firestore or DNS change is involved. The old PNGs
are untouched, so the previous markup works as soon as the revert lands.
