# Token system in the business website and staff panel

Owner request, 15 Dec 2026 20:30 (Telegram): the QR token site stays as it is for customers, the
staff/owner list goes into our panel, the Google Sheet stays the data base, the token link goes on
the official website, and at the counter staff can issue a token themselves with basic details.

## What the token system is

| Piece | Where |
| --- | --- |
| Customer page (name + mobile -> token number) | Apps Script web app `Netra QR Token`, `/exec` |
| Staff list (phone table) | same web app, `?page=list&key=...` |
| JSON feed | same web app, `?page=json&key=...` |
| Data | Google Sheet `Shop Token Register - 15 Dec 2026`, `1iVk3x2TymGudqjjkfzeBngCus-mDWwJE6GHXuUEJBEI` |
| Columns | A Token, B Naam / Name, C Mobile, D Time (IST), E Raw, F Date (IST) (added here) |

The token web app is the only writer of that sheet. The panel never touches the sheet directly,
so numbering and the same-mobile check live in one place.

## Flow (deployed 15 Dec 2026)

```
customer phone  --QR-->  token web app  --append row-->  Google Sheet
customer phone  --website link (?src=website)--> same page, token typed "website"
staff panel     --POST--> staff Apps Script  --append row--> Google Sheet
staff panel     <--POST-- staff Apps Script  <--read---- Google Sheet
```

Both scripts write the same sheet; each computes "today's max + 1" under LockService, so numbering
agrees. A collision is only possible if a customer and the counter submit in the same instant.

* Every logged-in staff can issue a token at the counter (default; confirm with the owner).
* Cancel is admin-only.
* The staff backend reads and writes the token sheet directly with SpreadsheetApp (same Google
  account owns it), so it needs no API key and no new OAuth scope. `tests/token-integration.test.js`
  fails if a token key ever appears in a browser file.
* Numbering is per day: token = today's max + 1, so the queue starts at 1 every morning. The same
  mobile gets the same token only within the same day.
* Every token carries its type in column F: `staff` (counter), `self` (customer on the QR page),
  `website` (customer came from a site link with `?src=website`). Column G holds the staff email.
* The customer page never expires: no campaign window, no kill switch.
* A daily cap (`TOKEN_DAY_CAP`, 250) closes the counter if the public page is spammed.

## Files

| File | Change |
| --- | --- |
| `staff/index.html` | new `#tok` section at the top of the panel: next-token banner, issue form, result card, today's list, search, link to the customer page |
| `staff/staff.js` | `listTokens` / `issueToken` / `cancelToken` calls, 20 s refresh, admin-only cancel |
| `staff/staff.css` | styles for the section (light and dark) |
| `apps-script/Tokens.gs` | **new** - staff backend actions; proxies to the token app with the key from Script Properties |
| `apps-script/Code.gs` | three `case` lines in `doPost` routing to those actions |
| `apps-script/token/Tokens.gs` | **new** - drop-in file for the token web app: `page=stafflist`, POST issue/cancel, per-day numbering, Date column, cap |
| `index.html` | token link in the section menu, a second hero button, and a `TODAY TOKEN` panel after the hero |
| `link/link-config.json`, `link/link.js` | token button on the QR-poster /link page |
| `tests/token-integration.test.js`, `.github/workflows/token-integration.yml` | coverage for all of the above |

## Deploy runbook (owner go-ahead required, one step at a time)

Nothing below is done yet. Shop hours are 9:30-2 and 4:30-8; deploy after close or before opening.

1. **Token web app** (Apps Script project `Netra QR Token`)
   a. Open the project, add `apps-script/token/Tokens.gs` as a new file.
   b. Add the two wire-up lines to `doGet` / add `doPost` (header of that file).
   c. Copy the project's current `Code.gs` and customer `Index.html` into `apps-script/token/`
      in this repo, so the source stops living only inside Apps Script.
   d. Deploy > Manage deployments > edit the existing deployment > new version. Note the version.
   e. Check: customer page still opens and registers (use a test mobile, then delete the row);
      `?page=list&key=` still works; `?page=stafflist&key=` returns today's entries.
2. **Staff backend** (Apps Script behind `/staff/`)
   a. Add `apps-script/Tokens.gs` to that project and the three `case` lines to `doPost`.
   b. Script properties: add `TOKEN_API_KEY` = the token app key (paste it in the editor, never in chat).
   c. Deploy a new version of the existing deployment.
   d. Check: staff login works, Appointments still load, Tokens list loads, issuing returns a number.
3. **Website**: merge the PR. Pages publishes from `main`.
   e. Check: menu entry, hero button, token panel, /link button, and the staff panel on a phone.

Rollback: Apps Script keeps versions - restore the previous version of either project; the site
rolls back with a revert commit (GitHub Pages republishes from `main`).

## Open questions for the owner

1. Numbering: daily reset (implemented) or continuous.
2. Who can issue from the panel: every staff (implemented) or admin only.
3. Cancel from the panel: admin only (implemented) or nobody.
4. Link placement: menu + hero + panel + /link (implemented).
5. Daily cap 250 (implemented).
6. Rename `Netra QR Token (temp)` and the sheet `Shop Token Register - 15 Dec 2026` to permanent names.

## Known gaps

* The live token project's `Code.gs` and customer `Index.html` are not in git yet (step 1c). Until
  they are, the repo copy in `apps-script/token/` covers only the new staff endpoints.
* `apps-script/Code.gs` in this repo is the last committed mirror; the deployed staff script was
  patched in place on 30 Nov 2026 (Version 4) and may be ahead of it. Apply the three `case` lines
  to the deployed copy, and re-sync the mirror when the editor is open.
* The panel's token list is fetched every 20 seconds while the panel is open; nothing polls in the
  background.
