#!/usr/bin/env python3
"""Refresh the house-number data for ward 47-ARAIL (zone 5-NAINI) from the
Prayagraj Municipal Corporation property-tax register.

What it does
  1. Downloads the live file the page actually serves (house-number/house-records.js
     from the repo's main branch) as the baseline "before".
  2. Fetches the ward's rows from the same endpoint the PMC page itself uses.
  3. Rebuilds the data file in the format the live page expects.
  4. Writes refresh_report.txt with what changed, and a guardrail verdict.

Nothing is published here. The rebuilt file still has to be committed by hand.

Run it with:  python3 refresh.py
Options:
  --mask          write owner names masked (first word clear, later words as
                  first letter + one bullet per remaining letter) instead of
                  the register's full text. Off by default: the live file keeps
                  names as the register has them.
  --no-baseline   skip downloading the live baseline (compares against the
                  local copy in the work dir)
  --site-dir DIR  where house-records.js lives (default: <script>/site/house-number)
  --work-dir DIR  where arail.json and refresh_report.txt go (default: <script>)

The page loads house-number/house-records.js, so that is the one file this
writes and the only file ever published. arail.json is the raw payload exactly
as the register sent it, kept only as local proof of what the source returned
on that run: it holds personal data and must never be committed.
"""
import datetime
import hashlib
import http.cookiejar
import json
import os
import re
import sys
import urllib.parse
import urllib.request

BASE = "https://prayagrajmc.up.gov.in"
PAGE = BASE + "/PropertyBillPayment.html?propertyDetailSearchHome"
POST = BASE + "/PropertyBillPayment.html?searchData"
ZONE, WARD = "11897", "11947"            # 5-NAINI, 47-ARAIL
UA = ("Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 "
      "(KHTML, like Gecko) Chrome/124.0 Safari/537.36")

LIVE_URL = ("https://raw.githubusercontent.com/prayagi-store-and-services/"
            "prayagi-store-and-services.github.io/main/house-number/house-records.js")
LIVE_PAGE = "https://prayagi-store-and-services.github.io/house-number/"

HERE = os.path.dirname(os.path.abspath(__file__))


def _arg(name, default):
    argv = sys.argv[1:]
    for i, a in enumerate(argv):
        if a == name and i + 1 < len(argv):
            return argv[i + 1]
        if a.startswith(name + "="):
            return a.split("=", 1)[1]
    return default


# If this file sits in the site folder itself (as it does in the repo, next to
# app.js), default to that folder and keep the working files in ~/.munshi.
_IN_SITE = os.path.exists(os.path.join(HERE, "app.js"))
SITE = os.path.abspath(_arg("--site-dir", HERE if _IN_SITE else
                            os.path.join(HERE, "site", "house-number")))
WORK = os.path.abspath(_arg("--work-dir",
                            os.path.expanduser("~/.munshi") if _IN_SITE else HERE))
RAW = os.path.join(WORK, "arail.json")            # local only, never published
OUT = os.path.join(SITE, "house-records.js")      # the file the page actually loads
BASELINE = os.path.join(WORK, "prev", "house-records.js")  # local copy of what is live
REPORT = os.path.join(WORK, "refresh_report.txt")

# Guardrails agreed with Deepak.
NORMAL_TOTAL = 8515
MAX_NEW_OR_GONE = 200
MAX_TOTAL_DRIFT = 0.02
MIN_MOHALLAS = 32

HON = ['SMT.', 'SMT', 'SHRI', 'SH.', 'SH', 'SRI', 'LATE.', 'LATE', 'MOHD.', 'MOHD',
       'MOHAMMAD', 'MO.', 'MO', 'DR.', 'DR', 'MS.', 'MS', 'MR.', 'MR', 'KU.', 'KUMARI']


# ---------------------------------------------------------------- fetching
def fetch():
    jar = http.cookiejar.CookieJar()
    op = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(jar))
    op.addheaders = [("User-Agent", UA)]
    html = op.open(PAGE, timeout=60).read().decode("utf-8", "ignore")
    m = re.search(r'name="_csrf" value="([^"]+)"', html)
    if not m:
        sys.exit("could not find the _csrf token on the PMC page; the page may have changed")
    body = urllib.parse.urlencode({
        "_csrf": m.group(1),
        "searchDto.ownerName": "", "searchDto.mobileno": "",
        "searchDto.assWard1": ZONE, "searchDto.assWard2": WARD,
        "searchDto.assWard3": "0", "searchDto.houseNo": "",
    }).encode()
    req = urllib.request.Request(POST, data=body, headers={
        "Content-Type": "application/x-www-form-urlencoded; charset=UTF-8",
        "X-Requested-With": "XMLHttpRequest",
        "Referer": PAGE,
    })
    raw = op.open(req, timeout=180).read().decode("utf-8", "ignore")
    if not raw.strip():
        # The register answers 200 with an empty body when it has nothing to
        # return (seen 24 Dec 2026, from the site's own page as well).
        return []
    try:
        rows = json.loads(raw)
    except ValueError:
        sys.exit("the source did not return JSON (first 200 chars): %r" % raw[:200])
    if not isinstance(rows, list):
        sys.exit("the source returned %s, not a list of records" % type(rows).__name__)
    if rows and not isinstance(rows[0], dict):
        sys.exit("the source rows are %s, not objects" % type(rows[0]).__name__)
    need = {"houseNo", "proertyNo", "ownerName", "guardianName", "assWardDesc3", "mobileno"}
    if rows and not need.issubset(rows[0].keys()):
        sys.exit("source row shape changed; missing %s" % sorted(need - set(rows[0].keys())))
    return rows


# ---------------------------------------------------------------- shaping
def n(x):
    return re.sub(r"\s+", " ", (x or "").strip())


def is_agyat(name):
    u = n(name).upper()
    return (not u) or u.startswith("AGYAT") or u.startswith("AGAYT") or u == "NA"


def mask_name(owner):
    """First word clear, every later word as first letter + one bullet each."""
    clean = re.sub(r"[,.]+", " ", n(owner)).strip()
    toks = [t for t in clean.split(" ") if t]
    if not toks:
        return ""
    out = [toks[0]]
    for t in toks[1:]:
        letters = re.sub(r"[^A-Za-z0-9\u0900-\u097F]", "", t)
        if letters:
            out.append(letters[0] + "\u2022" * (len(letters) - 1))
    return " ".join(out)


def mob4(m):
    m = n(m)
    return m[-4:] if re.fullmatch(r"\*{6}\d{4}", m) else ""


def shape(rows, mask=False):
    """Turn the register rows into the two lists the page reads."""
    mohallas, named, agyat = [], [], []

    def midx(name):
        name = n(name)
        if name not in mohallas:
            mohallas.append(name)
        return mohallas.index(name)

    for r in rows:
        mi = midx(r.get("assWardDesc3"))
        house, pn, m4 = n(r.get("houseNo")), n(r.get("proertyNo")), mob4(r.get("mobileno"))
        if is_agyat(r.get("ownerName")):
            agyat.append([mi, house, pn, m4])
        else:
            father = n(r.get("guardianName"))
            if father.upper() in ("NA", "N/A"):
                father = ""
            owner = mask_name(r.get("ownerName")) if mask else n(r.get("ownerName"))
            named.append([mi, house, owner, father, pn, m4])
    return mohallas, named, agyat


def render(mohallas, named, agyat, sync, diff=None):
    """Write the data file. diff, when given, tells the page what this run changed."""
    head = [
        "/* वार्ड 47 अरैल (ज़ोन 5 नैनी) — प्रयागराज नगर निगम गृहकर रिकॉर्ड",
        "   स्रोत: %s" % PAGE,
        "   आख़िरी सिंक: %s · %d मकान (%d नाम दर्ज, %d नाम दर्ज नहीं) · %d मोहल्ले" %
        (sync, len(named) + len(agyat), len(named), len(agyat), len(mohallas)),
        "   नाम और पिता का नाम नगर निगम के रिकॉर्ड जैसे पूरे रखे गए हैं; मोबाइल के सिर्फ़ आख़िरी 4 अंक खोज के लिए रखे गए हैं, दिखाए नहीं जाते। */",
        'window.MUNSHI_SYNC="%s";' % sync,
    ]
    if diff:
        head.append("window.MUNSHI_DIFF=%s;" % json.dumps(
            {"added": int(diff["added"]), "gone": int(diff["gone"]), "changed": int(diff["changed"])},
            separators=(",", ":")))
    head += [
        "window.MUNSHI_MOHALLAS=%s;" % json.dumps(mohallas, ensure_ascii=False),
        "window.MUNSHI_NAMED=%s;" % json.dumps(named, ensure_ascii=False, separators=(",", ":")),
        "window.MUNSHI_AGYAT=%s;" % json.dumps(agyat, ensure_ascii=False, separators=(",", ":")),
    ]
    return "\n".join(head) + "\n"


def build(rows, sync, mask=False, diff=None):
    mohallas, named, agyat = shape(rows, mask)
    return render(mohallas, named, agyat, sync, diff), mohallas, named, agyat


def parse_data_file(text):
    def grab(var):
        m = re.search(r"window\.%s=(\[.*?\]);\n" % var, text, re.S)
        return json.loads(m.group(1)) if m else []
    sync = re.search(r'window\.MUNSHI_SYNC="([^"]+)"', text)
    return (sync.group(1) if sync else ""), grab("MUNSHI_MOHALLAS"), grab("MUNSHI_NAMED"), grab("MUNSHI_AGYAT")


def index_rows(mohallas, named, agyat):
    """property number -> comparable record with the mohalla by name, not index."""
    out = {}
    for r in named:
        mname = mohallas[r[0]] if r[0] < len(mohallas) else "?"
        out[r[4]] = (mname, r[1], r[2], r[3], r[5])
    for r in agyat:
        mname = mohallas[r[0]] if r[0] < len(mohallas) else "?"
        out[r[2]] = (mname, r[1], "", "", r[3])
    return out


# ---------------------------------------------------------------- main
def main():
    args = sys.argv[1:]
    mask = "--mask" in args
    use_baseline = "--no-baseline" not in args
    today = datetime.date.today().isoformat()

    # The raw payload holds personal data and must never sit in a repo working
    # tree where it could be committed by accident.
    probe = WORK
    while True:
        if os.path.isdir(os.path.join(probe, ".git")):
            sys.exit("work dir %s is inside a git repository; pass --work-dir "
                     "pointing outside it (arail.json must never be committed)" % WORK)
        parent = os.path.dirname(probe)
        if parent == probe:
            break
        probe = parent

    if use_baseline:
        try:
            req = urllib.request.Request(LIVE_URL, headers={"User-Agent": UA})
            live = urllib.request.urlopen(req, timeout=60).read().decode("utf-8", "ignore")
            os.makedirs(os.path.dirname(BASELINE), exist_ok=True)
            open(BASELINE, "w", encoding="utf-8").write(live)
            print("baseline: downloaded the live file (%d bytes)" % len(live.encode()))
        except Exception as exc:                      # noqa: BLE001
            print("baseline: download failed (%s), using the local copy" % exc)

    if not os.path.exists(BASELINE):
        sys.exit("no baseline file: cannot tell what changed")

    b_sync, b_moh, b_named, b_agyat = parse_data_file(open(BASELINE, encoding="utf-8").read())
    before = index_rows(b_moh, b_named, b_agyat)
    before_total = len(b_named) + len(b_agyat)

    rows = fetch()
    payload = json.dumps(rows, ensure_ascii=False)
    payload_sha = hashlib.sha256(payload.encode("utf-8")).hexdigest()
    print("downloaded %d records from the source" % len(rows))
    if not rows:
        msg = [
            "house-number refresh — %s" % today,
            "baseline (live page): sync %s · %d records (%d named, %d agyat) · %d mohallas" %
            (b_sync or "(none)", before_total, len(b_named), len(b_agyat), len(b_moh)),
            "source now: 0 records — the register answered with an empty body",
            "source payload: 0 records",
            "nothing written, nothing to commit",
            "guardrail: STOP — the source returned no data (direct request returned an empty body)",
        ]
        open(REPORT, "w", encoding="utf-8").write("\n".join(msg) + "\n")
        print("\n".join(msg))
        sys.exit(2)

    mohallas, named, agyat = shape(rows, mask)
    after = index_rows(mohallas, named, agyat)
    after_total = len(named) + len(agyat)

    added = sorted(set(after) - set(before))
    gone = sorted(set(before) - set(after))
    changed = sorted(pn for pn in set(before) & set(after) if before[pn] != after[pn])
    moh_added = [m for m in mohallas if m not in b_moh]
    moh_gone = [m for m in b_moh if m not in mohallas]

    text = render(mohallas, named, agyat, today,
                  {"added": len(added), "gone": len(gone), "changed": len(changed)})

    drift = abs(after_total - NORMAL_TOTAL) / float(NORMAL_TOTAL)
    problems = []
    if len(added) > MAX_NEW_OR_GONE:
        problems.append("%d new property numbers (limit %d)" % (len(added), MAX_NEW_OR_GONE))
    if len(gone) > MAX_NEW_OR_GONE:
        problems.append("%d gone property numbers (limit %d)" % (len(gone), MAX_NEW_OR_GONE))
    if drift > MAX_TOTAL_DRIFT:
        problems.append("total %d is %.1f%% away from %d" % (after_total, drift * 100, NORMAL_TOTAL))
    if len(mohallas) < MIN_MOHALLAS:
        problems.append("only %d mohallas (need %d)" % (len(mohallas), MIN_MOHALLAS))

    lines = [
        "house-number refresh — %s" % today,
        "baseline (live page): sync %s · %d records (%d named, %d agyat) · %d mohallas" %
        (b_sync or "(none)", before_total, len(b_named), len(b_agyat), len(b_moh)),
        "source now: %d records (%d named, %d agyat) · %d mohallas" %
        (after_total, len(named), len(agyat), len(mohallas)),
        "source payload: %d records · sha256 %s" % (len(rows), payload_sha),
        "new property numbers: %d" % len(added),
        "gone property numbers: %d" % len(gone),
        "changed rows: %d" % len(changed),
        "mohallas new: %d · gone: %d" % (len(moh_added), len(moh_gone)),
        "name format: %s" % ("masked" if mask else "as in the register (matches the live file)"),
        "guardrail: %s" % ("FAIL — do not commit" if problems else "PASS"),
    ]
    if problems:
        lines += ["  - " + p for p in problems]
    if added:
        lines.append("new: " + ", ".join(added[:40]))
    if gone:
        lines.append("gone: " + ", ".join(gone[:40]))
    if changed:
        lines.append("changed: " + ", ".join(changed[:40]))
    if moh_added:
        lines.append("mohallas new: " + ", ".join(moh_added))
    if moh_gone:
        lines.append("mohallas gone: " + ", ".join(moh_gone))

    os.makedirs(SITE, exist_ok=True)
    open(OUT, "w", encoding="utf-8").write(text)
    open(RAW, "w", encoding="utf-8").write(payload)
    open(REPORT, "w", encoding="utf-8").write("\n".join(lines) + "\n")
    print("\n".join(lines))
    print("\ncandidate written: %s (%d bytes)" % (OUT, len(text.encode())))


if __name__ == "__main__":
    main()
