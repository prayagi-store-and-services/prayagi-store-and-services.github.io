# Website content manager (owner-only) - setup, security, backup

## What it is
Owner-edited website content (services, notices, opening hours, social links, gallery, homepage heading, address/contact) stored in a private Google Sheet tab named `Content`, served by the existing Apps Script web app. The public page reads published items only and falls back to `content.json` in this repo if the backend is slow or down.

## Security model
- Public: `GET <web-app>?action=content`. Read-only, returns published items only (never drafts, emails, audit rows or staff data).
- Writes: `contentList`, `contentSave`, `contentSetStatus`, `contentDelete`. Each needs a valid admin session (emailed one-time code login, see `apps-script/Code.gs`) and is re-validated server-side (types, lengths, https-only links, platform host match, alt text required for images, no formula injection). Staff accounts cannot use them.
- Every write is recorded in the `Audit` tab. Rate limits and session expiry are the existing ones.
- No password, key or token is in this repo. The only secret-like data (session salt, sheet id) lives in Script Properties.
- Hand-edited sheet rows are re-validated when published.

## Deploy (owner action, Apps Script)
1. Open the Apps Script project, add a file `Content.gs` with the contents of `apps-script/Content.gs`, and replace `Code.gs` with `apps-script/Code.gs`.
2. Deploy > Manage deployments > edit the existing web app deployment > New version. Keep "Execute as: me" and "Anyone" (the URL in `calendar.js` and `site-content.js` does not change).
3. Test: open `<web-app>?action=content` (should show `"ok":true` and the lists). Log in at `/staff/` as admin, open "Website content", add a draft, publish it, reload the public site after about 5 minutes (cache) and confirm it appears. Unpublish and confirm it disappears.

## Images
Gallery and hero images are referenced by path (`assets/gallery/name.jpg`, added through a normal reviewed commit/PR) or by an `https://` link. Direct upload from the admin page is not built. No stock or invented photos are used.

## Backup and recovery
- The `Content` tab is part of the staff spreadsheet. Use File > Version history for point-in-time restore; make a copy (File > Make a copy) before big edits.
- `content.json` in the repo is the recovery copy of the public content. After a data loss, restore the sheet from version history, or republish items from `content.json` through the admin page.
- Export: File > Download > CSV on the `Content` tab.

## Social feeds
Links only. A live Instagram/Facebook post feed needs a Meta app token and is not claimed. YouTube recent videos could be added through the channel's public feed in a later step. Add X, Telegram or Threads only with the exact shop URL.
