#!/usr/bin/env python3
"""Finds the deepest official link for every notice, and proves it before it is
published.

Deepak's rule (28 Dec 2026): never send a visitor to a portal's home page when a
page for that notice exists. So the order is
  1. the online application / registration page itself,
  2. the notification PDF itself,
  3. the notice's own page on the board's site,
  4. the board's home page — only when nothing above could be proven.
A link is published only after this module fetched it: HTTP 200, and either a
real PDF or an HTML page that names this notice. Redirects are followed and the
final URL is what gets published.

Writes into data/jobs.json, per item, under "verify":
  apply   {url, ok, kind, status, checked_at}   registration page (deepest)
  notice  {url, ok, kind, status, checked_at}   PDF or the notice page
  website {url, ok, status, checked_at}         the board's home page, published
                                                only when nothing deeper works
  dates   [{label, value}]                      read off the official portal's own
                                                "Important Events" table, if any
"""
import datetime
import html
import os
import re
import shutil
import subprocess
import tempfile
import urllib.parse

IST = datetime.timezone(datetime.timedelta(hours=5, minutes=30))
UA = ('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 '
      '(KHTML, like Gecko) Chrome/124.0 Safari/537.36')

# The board's own home page. Each was opened before it was written here.
ORG_SITE = {
    'UPSC': 'https://www.upsc.gov.in/',
    'IBPS': 'https://www.ibps.in/',
    'UP Police भर्ती बोर्ड': 'https://uppbpb.gov.in/',
}
# Hosts whose link *is* the online application (the board's own registration portal).
APPLY_HOSTS = ('ibpsreg.ibps.in',)

STOP = {'rectt', 'test', 'posts', 'post', 'government', 'ministry', 'recruitment',
        'online', 'form', 'result', 'final', 'card', 'admit', 'examination', 'the',
        'various', 'posts.', 'under', 'india'}

APPLY_TEXT = re.compile(r'(apply\s*online|online\s*application|new\s*registration|'
                        r'register\s*now|click\s*here\s*to\s*apply|apply\s*now|'
                        r'आवेदन\s*करें|ऑनलाइन\s*आवेदन)', re.I)
NOTICE_TEXT = re.compile(r'(advertisement|advertisment|notification|notice|corrigendum|'
                         r'addendum|विज्ञापन|अधिसूचना|सूचना)', re.I)
OFFICIAL = re.compile(r'^https://([a-z0-9-]+\.)*(gov\.in|nic\.in|ibps\.in)(/|$)', re.I)


def fetch(url, timeout=25):
    """curl -L. Returns (status, content_type, body, final_url). Never raises."""
    out = subprocess.run(
        ['curl', '-sS', '-L', '--compressed', '-m', str(timeout), '-A', UA,
         '-w', '\n%{http_code}\t%{content_type}\t%{url_effective}', url],
        capture_output=True, timeout=timeout + 15)
    raw = out.stdout
    if out.returncode != 0 or not raw:
        return 0, '', b'', url
    body, _, tail = raw.rpartition(b'\n')
    parts = tail.strip().decode('latin-1').split('\t')
    if len(parts) < 3 or not parts[0].strip().isdigit():
        return 0, '', b'', url
    return (int(parts[0]), parts[1].strip().lower(), body,
            parts[2].strip() or url)


def text_of(body):
    t = body.decode('utf-8', 'ignore')
    t = re.sub(r'(?is)<(script|style|svg)[^>]*>.*?</\1>', ' ', t)
    t = html.unescape(re.sub(r'<[^>]+>', ' ', t))
    return re.sub(r'\s+', ' ', t).lower()


def words(title):
    return [w for w in re.findall(r'[a-z0-9\u0900-\u097f]{5,}', title.lower()) if w not in STOP]


def check(url, title, now):
    """Fetch one link and decide whether it really shows this notice."""
    status, ctype, body, final = fetch(url)
    rec = {'url': final if status == 200 else url, 'requested': url, 'status': status,
           'checked_at': now, 'ok': False,
           'kind': 'pdf' if url.lower().split('?')[0].endswith('.pdf') else 'page'}
    if status != 200 or len(body) < 500:
        return rec
    if rec['kind'] == 'pdf':
        # a PDF that is really a PDF, not an error page with a .pdf name
        rec['ok'] = ('pdf' in ctype or body[:5] == b'%PDF-') and len(body) > 20000
        return rec
    if 'html' not in ctype and 'text' not in ctype:
        return rec
    page = text_of(body)
    keys = words(title)
    hits = sum(1 for k in keys[:12] if k in page)
    rec['ok'] = hits >= max(1, min(2, len(keys)))
    rec['hits'] = hits
    return rec


def anchors(page_url, body):
    """Every <a> on the page as (absolute url, visible text)."""
    page = body.decode('utf-8', 'ignore')
    out = []
    for m in re.finditer(r'<a\b([^>]*)>(.*?)</a>', page, re.S | re.I):
        attrs, inner = m.group(1), m.group(2)
        href = re.search(r'href\s*=\s*"([^"]+)"', attrs, re.I) or \
            re.search(r"href\s*=\s*'([^']+)'", attrs, re.I)
        if not href:
            continue
        url = urllib.parse.urljoin(page_url, html.unescape(href.group(1)).strip())
        if not url.startswith('http'):
            continue
        text = re.sub(r'\s+', ' ', html.unescape(re.sub(r'<[^>]+>', ' ', inner))).strip()
        out.append((url, text))
    return out


def candidates(page_url, body):
    """Apply links first, then notification PDFs — deepest path wins."""
    apply_urls, notice_urls = [], []
    for url, text in anchors(page_url, body):
        host_path = urllib.parse.urlsplit(url)
        deep = len(host_path.path.strip('/')) > 1
        if url.lower().split('?')[0].endswith('.pdf') and deep:
            if NOTICE_TEXT.search(text) or NOTICE_TEXT.search(host_path.path):
                notice_urls.append(url)
        elif deep and OFFICIAL.match(url) and APPLY_TEXT.search(text):
            apply_urls.append(url)
    uniq = lambda xs: list(dict.fromkeys(xs))
    return uniq(apply_urls)[:3], uniq(notice_urls)[:3]


def first_ok(urls, title, now, kind=None):
    for url in urls:
        rec = check(url, title, now)
        if kind:
            rec['kind'] = kind
        if rec['ok']:
            return rec
    return None


# Only these labelled lines are lifted out of a notification, and only when the
# line carries a number (fee, age, last date) or real words (eligibility). A
# pattern that does not match prints nothing: no fee or age is ever guessed.
FACT_PATTERNS = {
    'fee': [r'(?i)(application\s*fee[^\n]{0,90})', r'(परीक्षा\s*शुल्क[^\n]{0,80})',
            r'(फीस[^\n]{0,80})', r'(शुल्क[^\n]{0,70})'],
    'age': [r'(?i)(age\s*(?:limit|as\s*on|relaxation)[^\n]{0,90})',
            r'(आयु\s*सीमा[^\n]{0,80})', r'(आयु[^\n]{0,60})'],
    'eligibility': [r'(?i)(educational\s*qualification[s]?[^\n]{0,150})',
                    r'(शैक्षणिक\s*योग्यता[^\n]{0,130})', r'(योग्यता[^\n]{0,110})'],
    'last_date': [r'(?i)((?:last|closing)\s*date[^\n]{0,80})',
                  r'(अंतिम\s*तिथि[^\n]{0,80})', r'(आवेदन\s*की\s*अंतिम[^\n]{0,70})'],
    'posts': [r'(?i)((?:total|कुल)\s*(?:posts?|पद)[^\n]{0,60})'],
}


def pdf_text(url):
    """Text of a notification PDF, when it is a text PDF and poppler is here."""
    if not shutil.which('pdftotext'):
        return ''
    tmp = tempfile.mkdtemp()
    try:
        path = os.path.join(tmp, 'n.pdf')
        out = subprocess.run(['curl', '-sS', '-L', '--compressed', '-m', '20', '-A', UA,
                              '-o', path, url], capture_output=True, timeout=30)
        if out.returncode != 0 or not os.path.exists(path) or os.path.getsize(path) < 20000:
            return ''
        with open(path, 'rb') as fh:
            if fh.read(5) != b'%PDF-':
                return ''
        txt = subprocess.run(['pdftotext', '-layout', '-l', '6', path, '-'],
                             capture_output=True, timeout=60)
        return txt.stdout.decode('utf-8', 'ignore')
    except Exception:
        return ''
    finally:
        shutil.rmtree(tmp, ignore_errors=True)


def ocr_text(url):
    """Scanned notices have no text layer; read the first pages with tesseract."""
    if not (shutil.which('pdftoppm') and shutil.which('tesseract')):
        return ''
    tmp = tempfile.mkdtemp()
    try:
        path = os.path.join(tmp, 'n.pdf')
        out = subprocess.run(['curl', '-sS', '-L', '--compressed', '-m', '30', '-A', UA,
                              '-o', path, url], capture_output=True, timeout=45)
        if out.returncode != 0 or not os.path.exists(path) or os.path.getsize(path) < 20000:
            return ''
        subprocess.run(['pdftoppm', '-r', '200', '-f', '1', '-l', '2', '-png', path,
                        os.path.join(tmp, 'p')], capture_output=True, timeout=120)
        text = []
        for img in sorted(p for p in os.listdir(tmp) if p.endswith('.png')):
            langs = 'hin+eng'
            run = subprocess.run(['tesseract', os.path.join(tmp, img), '-', '-l', langs],
                                 capture_output=True, timeout=120)
            if run.returncode != 0:
                run = subprocess.run(['tesseract', os.path.join(tmp, img), '-', '-l', 'eng'],
                                     capture_output=True, timeout=120)
            text.append(run.stdout.decode('utf-8', 'ignore'))
        return '\n'.join(text)
    except Exception:
        return ''
    finally:
        shutil.rmtree(tmp, ignore_errors=True)


def valid_date(value):
    """A date only counts when it is a real calendar date in the exam window."""
    m = re.search(r'(\d{1,2})[-/.]\s?(\d{1,2})[-/.]\s?(\d{4})', value)
    if not m:
        return False
    d, mo, y = int(m.group(1)), int(m.group(2)), int(m.group(3))
    return 1 <= d <= 31 and 1 <= mo <= 12 and 2025 <= y <= 2028


def sane(key, value):
    """Reject anything that cannot be a real number for that field.

    OCR of a scanned notice returns dates like 4-42-2026; a value carrying a
    date that is not a real calendar date is thrown away whole, and a fee must
    be written with a currency mark. A wrong number is worse than no row.
    """
    for d in re.findall(r'\d{1,2}[-/.]\s?\d{1,2}[-/.]\s?\d{2,4}', value):
        if not valid_date(d):
            return False
    nums = [int(n) for n in re.findall(r'\b\d{1,6}\b', value)]
    if key == 'last_date':
        return valid_date(value)
    if key == 'fee':
        has_currency = re.search(r'(₹|rs\.?|रु\.?|रुपये|/-)', value, re.I)
        return bool(has_currency) and any(10 <= n <= 5000 for n in nums)
    if key == 'age':
        ages = [n for n in nums if 14 <= n <= 60]
        return len(ages) >= 2
    if key == 'posts':
        return bool(nums) and 1 <= max(nums) <= 200000
    if key == 'eligibility':
        return len(re.findall(r'[A-Za-z\u0900-\u097f]{3,}', value)) >= 3
    return True


def clean_line(s):
    s = re.sub(r'[ \t]{2,}', ' ', s).strip(' .|-')
    return s[:180]


def extract_facts(urls, title):
    """Best effort: read labelled lines off the notification PDF itself."""
    for url in urls[:2]:
        text = pdf_text(url)
        if len(text) < 400:
            text = ocr_text(url)   # scanned notice: read the image
        if len(text) < 200:
            continue
        facts = {}
        for key, pats in FACT_PATTERNS.items():
            for pat in pats:
                m = re.search(pat, text)
                if not m:
                    continue
                value = clean_line(m.group(1))
                if len(value) < 8 or not sane(key, value):
                    continue
                facts[key] = value
                break
        if facts:
            return facts, url
    return {}, None


def dates_from_portal(body):
    """IBPS registration portals print their own event table; read it verbatim."""
    page = body.decode('utf-8', 'ignore')
    m = re.search(r'id="appltblIndx"(.*?)</table>', page, re.S)
    if not m:
        return []
    rows = []
    for label, value in re.findall(r'<tr>\s*<td[^>]*>(.*?)</td>\s*<td[^>]*>(.*?)</td>', m.group(1), re.S):
        label = re.sub(r'\s+', ' ', html.unescape(re.sub(r'<[^>]+>', ' ', label))).strip()
        value = re.sub(r'\s+', ' ', html.unescape(re.sub(r'<[^>]+>', ' ', value))).strip()
        if label and re.search(r'\d{2}/\d{2}/\d{4}', value) and len(label) > 5:
            rows.append({'label': label, 'value': value})
        if len(rows) >= 5:
            break
    return rows


def enrich(items, pdf_budget=8, seconds_budget=45):
    """Attach a verified 'verify' block to every item. Mutates and returns items.

    Reading a notification PDF costs a download, so only a few are read per run
    (pdf_budget) and only while the clock allows (seconds_budget). Items that
    did not get their turn keep no facts_at stamp, so the next run picks them up.
    """
    now = datetime.datetime.now(IST).isoformat(timespec='seconds')
    started = datetime.datetime.now()
    sites = {}
    for it in items:
        site = ORG_SITE.get(it.get('org'))
        if site and site not in sites:
            st, ct, bd, fin = fetch(site)
            sites[site] = {'url': site, 'ok': st == 200 and len(bd) > 1000,
                           'status': st, 'checked_at': now, 'kind': 'page'}
        v = {'checked_at': now, 'apply': None, 'notice': None, 'dates': []}
        host = re.sub(r'^https?://', '', it['url']).split('/')[0].lower()

        if host in APPLY_HOSTS:
            # the board's link already is the registration page
            rec = check(it['url'], it['title'], now)
            rec['kind'] = 'portal'
            v['apply'] = rec
            if rec['ok']:
                st, ct, bd, fin = fetch(it['url'])
                v['dates'] = dates_from_portal(bd) if bd else []
        elif it['url'].lower().split('?')[0].endswith('.pdf'):
            v['notice'] = check(it['url'], it['title'], now)
        else:
            # a notice page: look for the deepest link it offers before using it
            status, ctype, body, final = fetch(it['url'])
            page_url = final if status == 200 else it['url']
            apply_urls, notice_urls = candidates(page_url, body) if body else ([], [])
            v['apply'] = first_ok(apply_urls, it['title'], now)
            v['notice'] = first_ok(notice_urls, it['title'], now)
            if not v['notice']:
                v['notice'] = check(it['url'], it['title'], now)
            v['pdf_candidates'] = notice_urls

        # fees / age / eligibility / last date, straight off the notification PDF
        old = it.get('verify') or {}
        already = old.get('facts_at') == now[:10] and 'facts' in old
        pdfs = []
        if it['url'].lower().split('?')[0].endswith('.pdf'):
            pdfs.append(it['url'])
        for rec in (v.get('notice'), v.get('apply')):
            if rec and rec.get('ok') and rec.get('kind') == 'pdf':
                pdfs.append(rec['url'])
        pdfs += v.pop('pdf_candidates', [])
        pdfs = list(dict.fromkeys(pdfs))
        if already:
            v['facts'], v['facts_source'] = old.get('facts') or {}, old.get('facts_source')
            v['facts_at'] = old.get('facts_at')
        elif pdfs and pdf_budget > 0 and (datetime.datetime.now() - started).seconds < seconds_budget:
            pdf_budget -= 1
            v['facts'], v['facts_source'] = extract_facts(pdfs, it['title'])
            v['facts_at'] = now[:10]
        else:
            v['facts'], v['facts_source'] = {}, None

        # the board's home page rides along at every stage (Deepak, 28 Dec):
        # direct link first, official website last — never instead of it
        v['website'] = sites.get(site)
        it['verify'] = v
    return items
