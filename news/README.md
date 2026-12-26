# सत्यापित सूचना केंद्र — news watch page

Static page for Prayagi Store & Services that lists only news verified against an
official/primary source. No backend, no external fonts, no scripts. Free hosting on
GitHub Pages.

## Files (this folder is what gets deployed)

- `index.html` — the page (generated, do not hand-edit)
- `data.json` — items + sources + last-checked time (the single source of truth)
- `logo.jpg` — brand logo (same file as the business site's `assets/logo.jpg`)

Build source lives one folder up in `/downloads/newswatch-src/`:
`data.json` (edit this) + `build.py` (renders `index.html`).

## Adding an item

1. Edit `newswatch-src/data.json`, add an object to `items`:

```json
{
  "id": "short-unique-id",
  "section": "verified",
  "status": "VERIFIED",
  "date": "2026-12-24",
  "date_label": "24 दिसंबर 2026 (गुरुवार)",
  "title": "headline, plain facts only",
  "body": "what the official source says",
  "action": "क्या करें: what a normal person should do (optional)",
  "source_name": "source name as it appears on the document",
  "source_meta": "filing/notice date and time",
  "source_url": "https:// direct link to the primary document"
}
```

What was posted where (Instagram/Threads links, status times, PR numbers) is an
internal note and must never go into this folder. `build.py` moves any `posted`
block out of `data.json` into a private record before writing, so the published
`data.json` carries only what the page shows.

2. Update `last_checked_at` and `last_checked_label` (IST, 12-hour with AM/PM).
3. Run `python3 newswatch-src/build.py` (copies `data.json` into this folder and
   regenerates `index.html`).
4. Open `index.html` and check the render at 1280px and 390px wide before pushing.

## Rules baked into the page

- No item without a primary official source. News sites, social posts and reels are
  not proof.
- Politics, religion, a named person, money or a promise: ask the owner before posting.
- Old items are never deleted; a newer status is added to the same item.
- If nothing is verified, the page shows the empty state. Never fill it to look busy.

## Deploy

- Repo: `prayagi-store-and-services/prayagi-store-and-services.github.io`
- Folder: `news/` (index.html, data.json, logo.jpg)
- Branch + PR, merge on green checks, then verify live:
  `https://prayagi-store-and-services.github.io/news/`

## Dedupe (private)

The list of items already published lives in `data.json` itself (item ids). Which
platform each item went to, and with what link, is kept outside the repo in a
private record (`/workspace/news-watch/posted.json` on the agent's side). Before
posting, check the item id is not already in `data.json`.
