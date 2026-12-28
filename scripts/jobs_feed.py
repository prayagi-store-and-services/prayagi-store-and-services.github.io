#!/usr/bin/env python3
"""Prayagi Store & Services — jobs / admit card / result feed builder.

Pulls notices only from official government sources, merges them into
data/jobs.json, drops stale ones, and hands the result to jobs_render.py.

Run by .github/workflows/jobs-feed.yml every 3 hours, or by hand:
    python3 scripts/jobs_feed.py && python3 scripts/jobs_render.py

Rules baked in:
  * an item exists only because a board's own page listed it; the link goes to
    that page and nothing here writes eligibility, fees or last dates;
  * a source that fails is skipped — its old items stay and its checked stamp
    does not move, so the page never claims a stale item was just checked;
  * sources that cannot be reached from a server (SSC, UPSSSC, RRB, UP board
    results — they time out from outside India) are simply not listed.
"""
import datetime
import html
import json
import pathlib
import re
import subprocess

ROOT = pathlib.Path(__file__).resolve().parent.parent
DATA = ROOT / 'data' / 'jobs.json'
IST = datetime.timezone(datetime.timedelta(hours=5, minutes=30))

# how long an item stays on the page, counted from the date the board printed
KEEP_DAYS = {'job': 30, 'admit': 21, 'result': 21}
MAX_ITEMS = 20
UA = ('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 '
      '(KHTML, like Gecko) Chrome/124.0 Safari/537.36')


def fetch(url, timeout=25):
    """curl, not urllib: several government servers reject urllib's handshake."""
    base = ['curl', '-sS', '-L', '--compressed', '-m', str(timeout), '-A', UA]
    last = ''
    for extra in ([], ['--http1.1', '--tlsv1.2']):
        out = subprocess.run(base + extra + [url], capture_output=True, timeout=timeout + 10)
        if out.returncode == 0 and len(out.stdout) > 500:
            return out.stdout.decode('utf-8', 'ignore')
        last = (out.stderr.decode('utf-8', 'ignore').strip()[:200]
                or f'short response ({len(out.stdout)} bytes)')
    raise RuntimeError(last)


def clean(s):
    return re.sub(r'\s+', ' ', html.unescape(re.sub(r'<[^>]+>', '', s))).strip()


def classify(title):
    t = title.lower()
    if any(k in t for k in ('admit card', 'e-admit', 'hall ticket', 'प्रवेश पत्र', 'एडमिट')):
        return 'admit'
    if any(k in t for k in ('result', 'merit list', 'cut-off', 'cut off', 'परिणाम', 'रिजल्ट')):
        return 'result'
    return 'job'


def iso(dmy):
    """17-12-2026 -> 2026-12-17 (only when the board printed a date)."""
    m = re.match(r'(\d{2})-(\d{2})-(\d{4})', dmy.strip())
    return f'{m.group(3)}-{m.group(2)}-{m.group(1)}' if m else None


# ------------------------------------------------------------------ sources
def upsc():
    """UPSC whats-new — server-rendered list; titles carry the type."""
    base = 'https://www.upsc.gov.in'
    page = fetch(base + '/whats-new')
    items = []
    for tag in re.findall(r'<a\b[^>]*class="lu-item-inner"[^>]*>', page):
        href = re.search(r'href="([^"]+)"', tag)
        label = re.search(r'aria-label="([^"]+)"', tag)
        if not href or not label:
            continue
        title = html.unescape(label.group(1)).strip()
        if len(title) < 12:
            continue
        url = href.group(1)
        items.append(dict(title=title, org='UPSC', published=None,
                          url=url if url.startswith('http') else base + url,
                          source='UPSC — upsc.gov.in', category=classify(title)))
    return items


def ibps():
    """IBPS — recruitment block, links go to the official registration portals."""
    page = fetch('https://www.ibps.in/')
    items = []
    for m in re.finditer(r'<a[^>]+href="(https://ibpsreg\.ibps\.in/[^"]+)"[^>]*>(.*?)</a>', page, re.S):
        title = clean(m.group(2))
        if len(title) < 15:
            continue
        # "… Registration From 24-Dec-2026" -> headline + date, easier to read
        title = re.sub(r'\s*Registration From\s+\d{2}-[A-Za-z]{3}-\d{2,4}\s*$', '', title, flags=re.I).strip()
        date = re.search(r'(\d{2})-([A-Za-z]{3})-(\d{2,4})', title)
        published = None
        if date:
            try:
                published = datetime.datetime.strptime(
                    f'{date.group(1)}-{date.group(2)}-{date.group(3)}', '%d-%b-%y').date().isoformat()
            except ValueError:
                published = None
        items.append(dict(title=title, org='IBPS', published=published, url=m.group(1),
                          source='IBPS — ibps.in', category=classify(title)))
    return items


def uppbpb():
    """UP Police Recruitment & Promotion Board — notice list with printed dates."""
    base = 'https://uppbpb.gov.in'
    page = fetch(base + '/Home/Notice')
    block = page[page.find('id="noticeList"'):]
    items = []
    for li in re.findall(r'<li>(.*?)</li>', block, re.S):
        href = re.search(r"href='([^']+)'", li)
        if not href:
            continue
        title = clean(re.sub(r'<p class="date".*?</p>', '', li, flags=re.S))
        title = re.sub(r'\[\s*Notice Board\s*\]', '', title).strip()
        if len(title) < 12:
            continue
        date = re.search(r'(\d{2}-\d{2}-\d{4})', li)
        url = href.group(1)
        items.append(dict(title=title, org='UP Police भर्ती बोर्ड', published=iso(date.group(1)) if date else None,
                          url=url if url.startswith('http') else base + url,
                          source='UPPRPB — uppbpb.gov.in', category=classify(title)))
    return items


def railway():
    """Railway Recruitment Boards — kept for the day a CEN is announced.

    Every Railway host tried on 2026-12-28 timed out from outside India
    (rrb.indianrailways.gov.in, rrbcdg.gov.in/employment-notices.php,
    indianrailways.gov.in, rrbapply.gov.in), so this stays off until one of
    them answers and its notice list parses. Nothing here invents a CEN.
    """
    base = 'https://rrb.indianrailways.gov.in'
    page = fetch(base + '/')
    items = []
    for m in re.finditer(r'<a[^>]+href="([^"]+)"[^>]*>(.*?)</a>', page, re.S):
        title = clean(m.group(2))
        if len(title) < 15 or not re.search(r'(CEN|notice|result|admit)', title, re.I):
            continue
        items.append(dict(title=title, org='Railway (RRB)', published=None,
                          url=m.group(1) if m.group(1).startswith('http') else base + m.group(1),
                          source='RRB — indianrailways.gov.in', category=classify(title)))
    return items


RAILWAY_ENABLED = False   # flip to True the day the board answers a server
SOURCES = [('upsc', upsc), ('ibps', ibps), ('uppbpb', uppbpb)]
if RAILWAY_ENABLED:
    SOURCES.append(('railway', railway))
# Not wired yet, on purpose: UPPSC (uppsc.up.nic.in) and NCS (ncs.gov.in) render
# their lists with JavaScript and need their own JSON endpoint; SSC, UPSSSC, RRB,
# upresults and employmentnews time out from any server outside India.


# ------------------------------------------------------------------ store
def load():
    if DATA.exists():
        return json.loads(DATA.read_text(encoding='utf-8'))
    return {'generated_at': None, 'sources': {}, 'items': []}


def key(url):
    return re.sub(r'[^a-z0-9]+', '-', url.lower()).strip('-')[-80:]


def merge(store, fresh, now):
    by_url = {i['url']: i for i in store['items']}
    added = 0
    for it in fresh:
        cur = by_url.get(it['url'])
        if cur:
            if it['title'] != cur['title']:
                cur['title'] = it['title']
                cur['category'] = it['category']
                cur['updated_at'] = now
            if it.get('published') and not cur.get('published'):
                cur['published'] = it['published']
            continue
        it['id'] = key(it['url'])
        it['first_seen'] = now
        it['updated_at'] = now
        store['items'].append(it)
        by_url[it['url']] = it
        added += 1
    return added


def prune(store, now):
    """Keep the page short and useful: newest first, every source and every
    category still represented, old items gone."""
    today = datetime.date.fromisoformat(now[:10])
    keep = []
    for it in store['items']:
        ref = it.get('published') or it['first_seen'][:10]
        try:
            days = (today - datetime.date.fromisoformat(ref)).days
        except ValueError:
            days = 0
        if days <= KEEP_DAYS[it['category']]:
            keep.append(it)

    def stamp_of(i):
        return i.get('published') or i['first_seen']

    keep.sort(key=stamp_of, reverse=True)

    # admit cards and results must not be crowded out by a board that only
    # posts vacancies, so each category keeps its newest few
    picked, seen = [], set()
    for cat in ('result', 'admit'):
        for it in [i for i in keep if i['category'] == cat][:4]:
            picked.append(it)
            seen.add(it['id'])
    per_source = max(3, MAX_ITEMS // max(1, len({i['source'] for i in keep})))
    used = {}
    for it in keep:
        if it['id'] in seen:
            continue
        if used.get(it['source'], 0) >= per_source:
            continue
        picked.append(it)
        seen.add(it['id'])
        used[it['source']] = used.get(it['source'], 0) + 1
        if len(picked) >= MAX_ITEMS:
            break
    picked.sort(key=stamp_of, reverse=True)
    store['items'] = picked[:MAX_ITEMS]


def main():
    now = datetime.datetime.now(IST).isoformat(timespec='seconds')
    store = load()
    store.setdefault('sources', {})
    for sid, fn in SOURCES:
        try:
            fresh = fn()
            if not fresh:
                raise ValueError('parsed 0 items')
            added = merge(store, fresh, now)
            store['sources'][fresh[0]['source']] = {'checked_at': now, 'items': len(fresh), 'ok': True}
            print(f'{sid}: {len(fresh)} seen, {added} new')
        except Exception as e:  # a broken source must never empty the feed
            for name in list(store['sources']):
                if sid in name.lower() or (sid == 'uppbpb' and 'UPPRPB' in name):
                    store['sources'][name]['ok'] = False
            print(f'{sid}: FAILED ({type(e).__name__}: {e})')
    prune(store, now)
    store['generated_at'] = now
    DATA.parent.mkdir(exist_ok=True)
    DATA.write_text(json.dumps(store, ensure_ascii=False, indent=2), encoding='utf-8')
    print(f'total items kept: {len(store["items"])}')


if __name__ == '__main__':
    main()
