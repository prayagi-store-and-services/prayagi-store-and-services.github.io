# Website rebuild — 21 December 2026 (Phase 1: public site)

Owner brief: "OFFICIAL WEBSITE DEVELOPMENT BRIEF" (Telegram, 21 Dec 2026 17:08), plus the
approved design screenshot (Q24 = 1, 17:13) and the three corrections:
mobile number instead of the landline (Q22 = 2), winter hours live with summer kept in
config (Q23 = 3), and `@prayagidigital` (not `@pragagidigital`).

## What changed

| Area | Before | After |
| --- | --- | --- |
| Markup validity | Two `<main>` elements, an unclosed `<section class="board">`, a broken HTML comment that printed text on the page, `p class="file-caption">` missing its `<`, two identical Google Maps iframes | One `<main>`, balanced markup (verified with a tag-stack parser), one map |
| Layout | Document-style "file card" page | Approved design: top strip, header nav, blue hero, trust row, green booking card + services grid, updates/about row, social row, hours/FAQ/contact row, footer |
| Styling | Inline `<style>` (page-specific) | `assets/site-2026.css` design system with the brief's palette |
| Scripts | Two inline `<script>` blocks (CSP sha256 hashes), one was the expired Navratri theme | `assets/home.js` + `assets/faq-data.js`; Navratri block deleted; CSP no longer needs script hashes |
| Services | 14 expandable document blocks | Same 14 services, same document lists, as compact cards in a 5-column grid (1 column on mobile) |
| Booking | Form + availability lower on the page | Green card with next available date + booking status + CTA; full form still on the page |
| Hours | Single winter table | Winter live (9:30–14:00, 16:30–20:00), summer table kept and auto-selected Apr–Sep; "open now" status |
| Phone | Mobile everywhere (2 Dec rule) | Unchanged: mobile 9235939809, landline nowhere (brief's landline section not applied) |
| Social | 4 links | Facebook, Instagram, X, YouTube at `@prayagidigital` + Google review; Threads/Pinterest/Twitch deliberately not published (unverified) |
| SEO | Title, description, OG | + canonical, Twitter card, `LocalBusiness` JSON-LD (verified facts only, no ratings), sitemap entries for the new legal pages |
| Legal | none | `/privacy.html`, `/terms.html` (draft for owner review) |

Preserved: booking form → Google Forms (`formResponse`), availability + queue backends
(`script.google.com`), staff login, token page, analytics consent banner, Metricool,
event/today notice scripts, `/link/`, `/kendra.html`, `/portfolio.html`, `/cm-kamal-yojana/`.

## Conflicts handled (not silently resolved)

1. **Public number** — brief says landline 0532-2972822 only. Owner answered Q22 = 2:
   mobile 9235939809, landline removed everywhere. Brief text not applied.
2. **Opening hours** — brief gives summer 9:00–13:00 / 17:00–20:00 and winter 9:00–14:00 /
   16:00–19:00. Owner answered Q23 = 3: winter stays 9:30–14:00 / 16:30–20:00 (live now),
   summer table configurable and auto-switched. The brief's exact times are **not** live.
3. **Handles** — brief has `@pragagidigital`; the verified handle is `@prayagidigital`.
4. **Photos** — the brief's concept visuals are not the shop. Hero uses `assets/editorial.png`
   with a visible "सांकेतिक चित्र" caption; gallery uses the real poster and logo only.
   A real shop photo is still needed.
5. **Prices** — the brief says do not show prices; the live site already shows owner-set
   prices, so they were carried over unchanged (removing them would be a regression).

## Evidence

- Tests: `node tests/csp-booking.test.js`, `node tests/homepage-contact.test.js`,
  `node tests/link-page.test.js`, `node tests/availability.test.js` — all pass.
  `tests/homepage-contact.test.js` now also reads `assets/home.js` for the ₹3000 charge note.
- Responsive: screenshots at 360 / 390 / 430 / 768 / 1024 / 1366 / 1920 px, no horizontal
  overflow at any width, no console errors.
- Measured on the local build (mobile 390px, cold): LCP 188 ms, CLS 0, DOMContentLoaded 109 ms,
  18 requests.
- DOM accessibility checks: one `h1`, no image without `alt`, no link without text,
  every form control inside a `<label>`, no button without an accessible name,
  heading order h1 → h2 → h3.
- Lighthouse could not be installed in this environment (npm timeouts); run it on the
  preview URL before merge: `npx lighthouse <preview-url> --preset=desktop --view`.

## Known limitations / next phases

- Admin panel + CMS: Phase 2 (needs an Apps Script redeploy approval).
- Seasonal hours: the Apr–Sep summer window is an assumption, pending owner confirmation.
- Real shop photo for the hero and gallery.
- Threads / Pinterest / Twitch handles unverified.
- `/privacy.html` and `/terms.html` are drafts that need the owner's approval.

## Rollback

Merge of this PR is a single revert: `git revert <merge-commit>` and push `main`;
GitHub Pages redeploys the previous `index.html`. No backend, DNS or Apps Script change is
involved in Phase 1.
