#!/usr/bin/env python3
"""Renders the jobs feed from data/jobs.json into static HTML.

Writes three things:
  * jobs/index.html        — the list page (भर्ती / एडमिट कार्ड / रिजल्ट)
  * jobs/<id>/index.html   — one page per notice: short details, dates when the
                             board printed them, and "महत्वपूर्ण लिंक"
  * index.html             — the homepage block between <!-- JOBS-HOME:START -->
                             and <!-- JOBS-HOME:END -->

Every link on a notice page comes from item['verify'], written by jobs_verify.py
after it actually fetched that link. A link that did not answer is not printed;
the page says so instead. No fee, age, eligibility or last date is invented here:
those live in the official notice and the page says exactly that.

Static on purpose: no JavaScript, works on GitHub Pages. Run after jobs_feed.py.
"""
import datetime
import html
import json
import pathlib
import re
import shutil

import jobs_lifecycle

ROOT = pathlib.Path(__file__).resolve().parent.parent
DATA = ROOT / 'data' / 'jobs.json'
INDEX = ROOT / 'index.html'
JOBS = ROOT / 'jobs'
OUT = JOBS / 'index.html'
IST = datetime.timezone(datetime.timedelta(hours=5, minutes=30))

LABEL = {'job': 'भर्ती', 'admit': 'एडमिट कार्ड', 'result': 'रिजल्ट'}
ICON = {'job': 'i-badge', 'admit': 'i-card', 'result': 'i-award'}
GROUP = [('job', 'भर्ती'), ('admit', 'एडमिट कार्ड'), ('result', 'रिजल्ट')]
HOME_COUNT = 3
SITE = 'https://prayagi-store-and-services.github.io'
DATE_LABEL = {
    'commencement of online registration of application': 'ऑनलाइन आवेदन शुरू',
    'closure of registration of application': 'आवेदन की अंतिम तिथि',
    'closure for editing application details': 'आवेदन सुधार की अंतिम तिथि',
    'last date for printing your application': 'आवेदन प्रिंट की अंतिम तिथि',
    'online fee payment': 'ऑनलाइन फीस भुगतान',
}
TOOL_LINKS = [
    ('/tools/#photo-resize', 'फ़ोटो रीसाइज़ (KB सहित)'),
    ('/tools/#sign-resize', 'सिग्नेचर / अंगूठा'),
    ('/tools/#pdf-merge', 'PDF बनाइए / जोड़िए'),
]
MONTHS = ['जनवरी', 'फरवरी', 'मार्च', 'अप्रैल', 'मई', 'जून', 'जुलाई',
          'अगस्त', 'सितंबर', 'अक्टूबर', 'नवंबर', 'दिसंबर']


def esc(s):
    return html.escape(str(s), quote=True)


def when(iso):
    """2026-12-28T10:01:41+05:30 -> 28 दिसंबर 2026, 10:01 AM"""
    d = datetime.datetime.fromisoformat(iso)
    return f'{d.day} {MONTHS[d.month - 1]} {d.year}, {d.strftime("%I:%M %p").lstrip("0")}'


def day(iso):
    d = datetime.date.fromisoformat(iso)
    return f'{d.day} {MONTHS[d.month - 1]} {d.year}'


def short_date(iso):
    """2026-12-28 -> 28/12/26 (the compact form sarkari-style lists use)."""
    d = datetime.date.fromisoformat(iso)
    return f'{d.day:02d}/{d.month:02d}/{d.strftime("%y")}'


def title_of(it):
    """Drop the board's own list prefix so the headline reads as a headline."""
    return re.sub(r'^Rectt Test\s*:\s*', '', it['title']).strip()


def post_of(it):
    """Post count and name, but only when the board's own headline states them."""
    m = re.match(r'^(\d{1,3})\s+Posts?\s+of\s+(.{6,})$', title_of(it), re.I)
    if not m:
        return None
    return {'count': int(m.group(1)), 'name': m.group(2).strip().rstrip('.')}


def host_of(url):
    return re.sub(r'^https?://', '', url).split('/')[0].lower()


def stamp(store):
    ok = [s for s, v in store['sources'].items() if v.get('ok')]
    bad = [s for s, v in store['sources'].items() if not v.get('ok')]
    line = f'आखिरी जाँच: {when(store["generated_at"])}'
    if ok:
        line += ' · स्रोत: ' + ', '.join(esc(s.split('—')[-1].strip()) for s in ok)
    if bad:
        line += ' · इन स्रोतों की जाँच अभी नहीं हो पाई: ' + ', '.join(esc(s.split('—')[-1].strip()) for s in bad)
    return line


# --------------------------------------------------------------- shared shell
def chrome(index, depth):
    """Header, footer and icon sprite lifted from the homepage, re-based for a
    page that sits `depth` folders deep."""
    up = '../' * depth
    top = index[index.find('<div class="topstrip">'):index.find('</header>') + len('</header>')]
    foot = index[index.find('<footer'):index.find('</footer>') + len('</footer>')]
    sprite = index[index.find('<svg width="0" height="0"'):]
    sprite = sprite[:sprite.find('</svg>') + len('</svg>')]

    def rebase(fragment):
        fragment = fragment.replace('"assets/', f'"{up}assets/')
        # section anchors belong to the homepage, not to this page
        fragment = re.sub(r'href="#(?!main")', 'href="/#', fragment)
        return fragment

    return rebase(top), rebase(foot), sprite


def shell(chrome_parts, depth, page_title, desc, canonical, body):
    top, foot, sprite = chrome_parts
    up = '../' * depth
    return f"""<!DOCTYPE html>
<html lang="hi">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="light">
<title>{esc(page_title)}</title>
<meta name="description" content="{esc(desc)}">
<link rel="canonical" href="{canonical}">
<link rel="icon" href="{up}assets/favicon.png">
<link rel="stylesheet" href="{up}assets/site-2026.css">
<link rel="stylesheet" href="{up}assets/jobs-feed.css">
<link rel="stylesheet" href="{up}assets/jobs-sarkari.css">
</head>
<body>
<a class="skip-link" href="#main">सीधे मुख्य सामग्री पर जाएँ</a>
{top}
<main id="main">
{body}
</main>
{foot}
{sprite}
</body>
</html>
"""


def tabs(active, counts, base):
    out = ['<div class="jobs-tabs" role="navigation" aria-label="सूचना के प्रकार">']
    total = sum(counts.values())
    out.append(f'<a class="jobs-tab{" is-on" if active == "all" else ""}" href="{base}">सभी <span class="n">{total}</span></a>')
    for key, label in GROUP:
        cls = 'jobs-tab is-on' if active == key else 'jobs-tab'
        out.append(f'<a class="{cls}" href="{base}#{key}">{label} <span class="n">{counts[key]}</span></a>')
    out.append('</div>')
    return ''.join(out)


# --------------------------------------------------------------- sarkari tables
def row(cells, cls=''):
    """One table row; a cell is text or (text, colspan)."""
    out = []
    for cell in cells:
        text, span = (cell, 1) if isinstance(cell, str) else cell
        sp = f' colspan="{span}"' if span > 1 else ''
        out.append(f'<td{sp}>{text}</td>')
    return f'<tr class="{cls}">{"".join(out)}</tr>' if cls else f'<tr>{"".join(out)}</tr>'


def table(title, rows, head=None):
    """A bordered table with the navy title band the reference site uses."""
    inner = [f'<tr class="srk-head"><td colspan="{head and len(head) or 2}">{esc(title)}</td></tr>']
    if head:
        inner.append('<tr class="srk-colhead">' + ''.join(f'<th>{esc(h)}</th>' for h in head) + '</tr>')
    inner += rows
    return f'<table><tbody>{"".join(inner)}</tbody></table>'


def kv_table(title, pairs):
    rows = [f'<tr><td style="min-width:38%;text-align:left;background:#f2f2f2">{esc(k)}</td>'
            f'<td style="text-align:left">{v}</td></tr>' for k, v in pairs]
    return table(title, rows)


def click(url, label='Click Here'):
    return (f'<a class="srk-click" href="{esc(url)}" target="_blank" '
            f'rel="noopener noreferrer">{label}</a>')


def unverified_flag(it):
    """Small tag on a notice whose official link nobody could reach.

    The pages promise every link was checked; this tag is how a notice that
    failed that check still shows up honestly instead of silently.
    """
    if it.get('status') != 'unverified':
        return ''
    return ('<span class="jobs-flag" title="official लिंक अभी नहीं खुला">'
            'लिंक जाँच बाकी</span>')


def reg_dates(it):
    """(start, last) exactly as the board printed them, or '' when it printed none."""
    v = it.get('verify') or {}
    start = last = ''
    for row in v.get('dates') or []:
        label = row.get('label', '').lower()
        value = (row.get('value') or '').strip()
        if not start and ('commencement' in label or 'start' in label or 'शुरू' in row.get('label', '')):
            start = value
        if not last and ('closure' in label or 'last date' in label or 'अंतिम' in row.get('label', '')):
            last = value
    if not last and it.get('expires_on'):
        last = day(it['expires_on'])
    return start, last


def short_dt(value):
    """'23/12/2026 08:00 AM' -> '23/12/2026' for the compact list line."""
    m = re.match(r'(\d{2}/\d{2}/\d{4})', value or '')
    return m.group(1) if m else (value or '')


def list_row(it):
    """A row of the list page: date | notice name | Click Here.

    The date is the one the board printed. first_seen is when our feed first
    saw the notice, which is not the notice date, so it never stands in for it:
    a row without a printed date shows a dash instead of today's date.
    """
    published = it.get('published')
    date_cell = short_date(published) if published else '—'
    meta = [esc(it['org'])]
    post = post_of(it)
    if post:
        meta.append(f'{post["count"]} पद')
    start, last = reg_dates(it)
    notice = short_date(published) if published else '—'
    line_one = (f'सूचना तारीख: {esc(notice)} · '
                f'आवेदन शुरू: {esc(short_dt(start)) if start else "—"}')
    line_two = f'अंतिम तिथि: {esc(short_dt(last)) if last else "—"}'
    return (f'<tr><td class="srk-date" style="min-width:78px">{date_cell}</td>'
            f'<td style="text-align:left"><a href="{esc(it["id"])}/">{esc(title_of(it))}</a>'
            f'{unverified_flag(it)}'
            f'<div class="srk-small">{" · ".join(meta)}</div>'
            f'<div class="srk-dates">{line_one}</div>'
            f'<div class="srk-dates">{line_two}</div></td>'
            f'<td style="min-width:92px"><a class="srk-click" href="{esc(it["id"])}/">Click Here</a></td></tr>')


def home_row(it):
    tag = LABEL[it['category']]
    meta = it['org']
    if it.get('published'):
        meta += f' · सूचना तारीख {day(it["published"])}'
    return (
        f'<li><span class="ui-ic" aria-hidden="true"><svg class="ic" aria-hidden="true">'
        f'<use href="#{ICON[it["category"]]}"/></svg></span><span>'
        f'<span class="job-tag tag-{it["category"]}">{tag}</span>'
        f'<a href="/jobs/{esc(it["id"])}/"><strong>{esc(title_of(it))}</strong></a>'
        f'{unverified_flag(it)}'
        f'<span class="jobs-meta">{esc(meta)}</span>'
        f'<span class="update-src">विवरण और महत्वपूर्ण लिंक देखें</span></span></li>'
    )


# --------------------------------------------------------------- detail page
def updates_rows(store, it):
    """Admit card / result rows for this vacancy, as the reference site shows them."""
    by_id = {i['id']: i for i in store['items']}
    rows = []
    for uid in it.get('updates', []):
        u = by_id.get(uid)
        if not u or u.get('status') not in ('active', 'unverified'):
            continue
        v = u.get('verify') or {}
        direct = v.get('apply') or v.get('notice') or v.get('website') or {}
        link = click(direct['url']) if direct.get('ok') else f'<a href="/jobs/{esc(u["id"])}/">विवरण</a>'
        rows.append(f'<tr><td style="text-align:left">{esc(LABEL[u["category"]])} — {esc(title_of(u))}</td>'
                    f'<td style="min-width:110px">{link}</td></tr>')
    return rows


def tools_table():
    rows = [f'<tr><td style="text-align:left"><a href="{esc(href)}">{esc(label)}</a></td>'
            f'<td style="min-width:92px"><a class="srk-click" href="{esc(href)}">Open</a></td></tr>'
            for href, label in TOOL_LINKS]
    return table('फ़ॉर्म की तैयारी — दुकान के टूल्स', rows)


def detail_body(store, it):
    v = it.get('verify') or {}
    facts = v.get('facts') or {}
    post = post_of(it)
    label = LABEL[it['category']]

    short = [('संस्था / विभाग', esc(it['org'])),
             ('सूचना का प्रकार', esc(label))]
    if post:
        short.append(('पद का नाम', esc(post['name'])))
        short.append(('कुल पद', f'<strong>{post["count"]:02d}</strong>'))
    if facts.get('posts'):
        short.append(('कुल पद (notification से)', esc(facts['posts'])))
    if it.get('published'):
        short.append(('सूचना तारीख', esc(day(it['published']))))
    reg_start, reg_last = reg_dates(it)
    last = facts.get('last_date') or reg_last
    if reg_start:
        short.append(('आवेदन शुरू', f'<strong>{esc(short_dt(reg_start))}</strong>'))
    if last:
        short.append(('आवेदन की अंतिम तिथि', f'<strong>{esc(short_dt(last))}</strong>'))
    short.append(('स्रोत', esc(host_of(it['url']))))

    dates = v.get('dates') or []
    dates_tbl = ''
    if dates:
        def dlabel(l):
            hi = DATE_LABEL.get(re.sub(r'\s+', ' ', l.strip().lower()))
            return esc(hi) if hi else esc(l)
        rows = [f'<tr><td style="text-align:left">{dlabel(d["label"])}</td>'
                f'<td style="min-width:45%"><strong>{esc(d["value"])}</strong></td></tr>' for d in dates]
        dates_tbl = table('Important Dates / महत्वपूर्ण तिथियाँ', rows, head=['कार्यक्रम', 'तिथि'])

    fee_tbl = (kv_table('Application Fee / आवेदन शुल्क', [('शुल्क', esc(facts['fee']))])
               if facts.get('fee') else '')
    age_tbl = (kv_table('Age Limit / आयु सीमा', [('आयु', esc(facts['age']))])
               if facts.get('age') else '')
    qual_tbl = (kv_table('Eligibility / योग्यता', [('शैक्षणिक योग्यता', esc(facts['eligibility']))])
                if facts.get('eligibility') else '')

    link_rows = []
    for rec, name in ((v.get('apply'), 'ऑनलाइन आवेदन / Apply Online'),
                      (v.get('notice'), 'सूचना / Download Notification'),
                      (v.get('website'), 'आधिकारिक वेबसाइट / Official Website')):
        if rec and rec.get('ok'):
            link_rows.append(f'<tr><td style="text-align:left">{esc(name)}</td>'
                             f'<td style="min-width:110px">{click(rec["url"])}</td></tr>')
    link_rows += updates_rows(store, it)
    if it.get('status') == 'unverified':
        unverified_note = ('<p class="srk-note"><strong>ध्यान दें:</strong> इस सूचना का official लिंक '
                           'अभी नहीं खुल रहा, इसलिए इसे जाँचा हुआ नहीं माना गया है। '
                           'जैसे ही बोर्ड की साइट खुलेगी, यही पेज अपने आप अपडेट हो जाएगा।</p>')
    else:
        unverified_note = ''
    links_tbl = (table('महत्वपूर्ण लिंक / Important Links', link_rows) if link_rows
                 else '<p class="srk-note">इस सूचना का कोई official लिंक जाँच में नहीं खुला, इसलिए यहाँ नहीं दिया गया।</p>')

    parent = ''
    pid = it.get('parent')
    if pid:
        par = next((i for i in store['items'] if i['id'] == pid), None)
        if par and par.get('status') == 'active':
            parent = (f'<p class="srk-note">यह अपडेट इस भर्ती का है: '
                      f'<a href="/jobs/{esc(par["id"])}/">{esc(title_of(par))}</a></p>')

    src = ''
    if facts:
        src_url = v.get('facts_source')
        src = ('<p class="srk-note">फीस, आयु और योग्यता official notification से जैसी लिखी है वैसी ली गई है'
               + (f' — <a href="{esc(src_url)}" target="_blank" rel="noopener noreferrer">notification PDF</a>'
                  if src_url else '') + '।</p>')

    return f"""
<div class="srk"><div class="srk-wrap">
<nav class="srk-crumb"><a href="/">होम</a> › <a href="/jobs/">नौकरी और अपडेट</a> › {esc(label)}</nav>
<h1>{esc(title_of(it))}</h1>
<h2>{esc(it['org'])} — {esc(label)}{f' ({post["count"]} पद)' if post else ''}</h2>
{kv_table(title_of(it) + ' : Short Details', short)}
{dates_tbl}
{fee_tbl}
{age_tbl}
{qual_tbl}
{parent}
{unverified_note}{links_tbl}
{src}
{tools_table()}
<div class="srk-cta">फॉर्म भरने में मदद चाहिए? दुकान पर आइए या
<a href="https://wa.me/919235939809" target="_blank" rel="noopener">WhatsApp कीजिए</a>। शुल्क सामने लिखा रहता है।</div>
<p class="srk-note">जो जानकारी official सूचना में नहीं मिली, वह इस पेज पर नहीं लिखी गई — कोई अनुमान नहीं लगाया जाता।</p>
<p class="srk-note"><a href="/jobs/">← सभी सूचनाओं की सूची</a></p>
</div></div>
"""


def list_body(store, items, counts, generated):
    """Only visible notices reach this page; hidden ones stay in data/jobs.json."""
    blocks = []
    for key, label in GROUP:
        rows = [list_row(i) for i in items if i['category'] == key]
        if rows:
            blocks.append(table(label, rows, head=['तारीख', 'सूचना', 'लिंक']))
    body = (''.join(blocks) if blocks else
            '<p class="srk-note">अभी कोई नई सूचना नहीं। नई official सूचना आते ही यहाँ दिखेगी।</p>')
    total = sum(counts.values())
    tabs_html = '<div class="srk-tabs">'
    tabs_html += f'<a class="on" href="/jobs/">सभी ({total})</a>'
    for key, label in GROUP:
        if not counts.get(key):
            continue   # an empty tab reads as "data hai, par dikh nahi raha"
        tabs_html += f'<a href="/jobs/#{key}">{esc(label)} ({counts[key]})</a>'
    tabs_html += '</div>'
    return f"""
<div class="srk"><div class="srk-wrap">
<nav class="srk-crumb"><a href="/">होम</a> › नौकरी और अपडेट</nav>
<h1>नौकरी और अपडेट — भर्ती, एडमिट कार्ड, रिजल्ट</h1>
<h2>सिर्फ़ official सूचना · हर लिंक जाँचा गया</h2>
{tabs_html}
{body}
<p class="srk-note">{stamp(store)} · कुल {total} सूचनाएँ · जाँच {generated}</p>
<p class="srk-note">तारीख़ वही है जो official सूचना में छपी है। जहाँ board ने तारीख़ नहीं दी, वहाँ "—" है — कोई अनुमान नहीं।</p>
<div class="srk-cta">फॉर्म भरने में मदद चाहिए? दुकान पर आइए या
<a href="https://wa.me/919235939809" target="_blank" rel="noopener">WhatsApp कीजिए</a>।</div>
<p class="srk-note">सूचना सिर्फ़ official साइट से। तारीख़, पात्रता और शुल्क की पुष्टि आप official पेज पर कर लें।</p>
</div></div>
"""


def main():
    store = json.loads(DATA.read_text(encoding='utf-8'))
    items = jobs_lifecycle.visible(store)   # hidden items stay in data, not on the site
    counts = {k: sum(1 for i in items if i['category'] == k) for k, _ in GROUP}
    generated = when(store['generated_at'])
    index = INDEX.read_text(encoding='utf-8')
    chrome1 = chrome(index, 1)
    chrome2 = chrome(index, 2)

    # ---------------- homepage block
    home_rows = ''.join(home_row(i) for i in items[:HOME_COUNT])
    home = (
        '<!-- JOBS-HOME:START — generated by scripts/jobs_render.py, do not edit by hand -->\n'
        '<section class="section" id="jobs"><div class="wrap"><div class="panel jobs-panel">'
        '<div class="panel-head"><span class="ph-ic" aria-hidden="true"><svg class="ic" aria-hidden="true">'
        '<use href="#i-badge"/></svg></span><h2>नौकरी और अपडेट</h2>'
        '<a class="panel-link" href="/jobs/">सभी देखें →</a></div>'
        '<p class="file-caption">सरकारी भर्ती, एडमिट कार्ड और रिजल्ट की ताज़ा सूचना। हर सूचना official साइट से जाँची गई है; '
        'पूरी जानकारी और महत्वपूर्ण लिंक हर सूचना के अपने पेज पर।</p>'
        + tabs('all', counts, '/jobs/') +
        f'<ul class="update-list">{home_rows}</ul>'
        f'<div class="jobs-foot"><span>{stamp(store)}</span><span>पुरानी सूचनाएँ अपने आप हट जाती हैं</span></div>'
        '</div></div></section>\n'
        '<!-- JOBS-HOME:END -->'
    )
    if '<!-- JOBS-HOME:START' in index:
        index = re.sub(r'<!-- JOBS-HOME:START.*?<!-- JOBS-HOME:END -->', home, index, flags=re.S)
    else:
        anchor = '<section class="wrap"><div class="hero-panel">'
        if anchor not in index:
            raise SystemExit('homepage anchor not found; insert the block by hand once')
        index = index.replace(anchor, home + '\n' + anchor, 1)
    INDEX.write_text(index, encoding='utf-8')

    # ---------------- list page
    OUT.parent.mkdir(exist_ok=True)
    OUT.write_text(shell(
        chrome1, 1,
        'नौकरी और अपडेट — भर्ती, एडमिट कार्ड, रिजल्ट | Prayagi Store & Services',
        'सरकारी भर्ती, एडमिट कार्ड और रिजल्ट की ताज़ा सूचना, हर सूचना के अपने पेज पर पूरी जानकारी और official लिंक के साथ।',
        f'{SITE}/jobs/',
        list_body(store, items, counts, generated)), encoding='utf-8')

    # ---------------- one page per notice
    keep = set()
    for it in items:
        d = JOBS / it['id']
        d.mkdir(parents=True, exist_ok=True)
        keep.add(it['id'])
        (d / 'index.html').write_text(shell(
            chrome2, 2,
            f'{title_of(it)} — {it["org"]} | Prayagi Store & Services',
            f'{title_of(it)} — {it["org"]} की official सूचना, महत्वपूर्ण लिंक और तिथियों के साथ।',
            f'{SITE}/jobs/{it["id"]}/',
            detail_body(store, it)), encoding='utf-8')

    for child in JOBS.iterdir():
        if child.is_dir() and child.name not in keep:
            shutil.rmtree(child)

    print(f'rendered {len(items)} items -> jobs/index.html + {len(keep)} detail pages + homepage block')


if __name__ == '__main__':
    main()
