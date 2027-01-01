#!/usr/bin/env python3
"""Visibility rules for the jobs feed (Deepak's rule, 28 Dec 2026).

Nothing is deleted when a vacancy goes stale. Every item keeps its place in
data/jobs.json and only its `status` changes, so a vacancy that later gets an
admit card or a result can come back to the site with the same URL:

  active    shown on /jobs/ and it has its own page
  hidden    still stored, not shown: its last date is over (or it aged out of
            its window) and no update has arrived for it yet

An admit card or a result that belongs to a hidden vacancy makes that vacancy
active again. A vacancy is the same vacancy when the board and at least two
significant words of the headline match — deliberately strict: a wrong pairing
would put one exam's admit card on another exam's page.

Also keeps the feed's storage bounded: hidden items older than KEEP_HIDDEN_DAYS
are dropped, which is the only place an item is ever removed.
"""
import datetime
import re

IST = datetime.timezone(datetime.timedelta(hours=5, minutes=30))

# how long an item stays on the site, counted from the date the board printed
KEEP_DAYS = {'job': 30, 'admit': 21, 'result': 21}
KEEP_HIDDEN_DAYS = 180
UPDATE_CATS = ('admit', 'result')

STOP = {
    'rectt', 'test', 'post', 'posts', 'government', 'ministry', 'recruitment',
    'online', 'form', 'result', 'final', 'card', 'admit', 'examination', 'the',
    'various', 'under', 'india', 'notice', 'corrigendum', 'addendum', 'apply',
    'dated', 'advertisement', 'भर्ती', 'सूचना', 'विज्ञप्ति', 'पदों', 'पर', 'के',
}
GENERIC = {'combined', 'grade', 'level', 'posts', 'various', 'direct', 'sahayak'}


def tokens(title):
    t = title.lower()
    t = re.sub(r'\b(19|20)\d{2}\b', ' ', t)
    t = re.sub(r'\b\d+\b', ' ', t)
    return {w for w in re.findall(r'[a-z0-9\u0900-\u097f]{5,}', t)
            if w not in STOP and w not in GENERIC}


def same_vacancy(a, b):
    """Same board, and at least two significant words in common."""
    if a.get('org') != b.get('org'):
        return False
    return len(tokens(a['title']) & tokens(b['title'])) >= 2


def working_days(start, end):
    """Mon-Sat, Sunday off (official holidays are not known here)."""
    if end <= start:
        return 0
    days = 0
    d = start
    while d < end:
        d += datetime.timedelta(days=1)
        if d.weekday() != 6:      # 6 = Sunday
            days += 1
    return days


def exam_date(item):
    """The exam date the notice printed, if it printed one."""
    for row in (item.get('verify') or {}).get('dates') or []:
        label = row.get('label', '').lower()
        if 'exam' in label or 'परीक्षा' in row.get('label', ''):
            m = re.search(r'(\d{2})/(\d{2})/(\d{4})', row.get('value', ''))
            if m:
                return f'{m.group(3)}-{m.group(2)}-{m.group(1)}'
    return None


def link_state(item):
    """alive / dead / unknown.

    A fetch that never completed (status 0) is unknown, not dead: a slow board
    must never make a live result disappear from the site.
    """
    v = item.get('verify') or {}
    recs = [v.get(k) for k in ('notice', 'apply') if v.get(k)]
    if any(r.get('ok') for r in recs):
        return 'alive'
    BLOCKED = {401, 403, 429}      # the page exists, it just refuses our bot
    if recs and all(isinstance(r.get('status'), int) and r['status'] >= 400
                    and r['status'] not in BLOCKED for r in recs):
        return 'dead'          # 404/410: the board itself says the page is gone
    return 'unknown'           # 200 but not the notice, or the fetch never finished


UNVERIFIED = 'unverified'


def unreachable(item):
    """The board never answered at all (status 0: DNS/TLS/connection failed).

    Deliberately narrow. 401/403/429 means the page exists but refuses our bot,
    and a 200 that is not the notice means we fetched something else; neither is
    this. Only a link nobody could reach makes a notice "unverified".
    """
    v = item.get('verify') or {}
    recs = [v.get(k) for k in ('notice', 'apply') if v.get(k)]
    if not recs or any(r.get('ok') for r in recs):
        return False
    return all(r.get('status') == 0 for r in recs)


def link_alive(item):
    return link_state(item) == 'alive'


def last_date(item):
    """The board's own closure date, when its portal printed one (IBPS does)."""
    for row in (item.get('verify') or {}).get('dates') or []:
        label = row.get('label', '').lower()
        if 'closure' in label or 'last date' in label:
            m = re.search(r'(\d{2})/(\d{2})/(\d{4})', row.get('value', ''))
            if m:
                return f'{m.group(3)}-{m.group(2)}-{m.group(1)}'
    return None


def age_days(item, today):
    ref = item.get('published') or item['first_seen'][:10]
    try:
        return (today - datetime.date.fromisoformat(ref)).days
    except ValueError:
        return 0


def stamp(store, now):
    """Set status / status_reason / expires_on / updates on every stored item."""
    today = datetime.date.fromisoformat(now[:10])
    items = store['items']

    for it in items:
        it['expires_on'] = last_date(it)
        it['updates'] = []

    # which items carry an update for which vacancy
    for upd in [i for i in items if i['category'] in UPDATE_CATS]:
        for vac in [i for i in items if i['category'] == 'job']:
            if same_vacancy(vac, upd):
                vac['updates'].append(upd['id'])
                upd['parent'] = vac['id']

    for it in items:
        days = age_days(it, today)
        window = KEEP_DAYS[it['category']]
        fresh_update = [u for u in it.get('updates', [])]
        over = bool(it['expires_on'] and today.isoformat() > it['expires_on'])
        stale = over or days > window
        if it['category'] == 'admit':
            # Deepak (28 Dec): an admit card stays until the exam date passes.
            # No exam date in the notice -> it never expires on age alone.
            exam = exam_date(it)
            gone = bool(exam and today.isoformat() > exam)
            it['status'] = 'hidden' if gone else 'active'
            it['status_reason'] = f'परीक्षा {exam} निकल गई' if gone else ''
        elif it['category'] == 'result':
            # Deepak (28 Dec): at least 15 working days after the result, then
            # while the board's own page still answers.
            since = datetime.date.fromisoformat(it.get('published') or it['first_seen'][:10])
            wd = working_days(since, today)
            state = link_state(it)
            it['status'] = 'hidden' if (wd >= 15 and state == 'dead') else 'active'
            it['status_reason'] = ('' if wd < 15 else
                                   {'alive': 'official लिंक अभी खुल रहा है',
                                    'unknown': '15 कार्यदिवस पूरे, लिंक की जाँच नहीं हो पाई',
                                    'dead': '15 कार्यदिवस पूरे, official लिंक बंद'}[state])
        elif stale and not fresh_update:
            it['status'] = 'hidden'
            it['status_reason'] = ('आवेदन की अंतिम तिथि निकल गई' if over
                                   else f'{days} दिन पुरानी, कोई नया अपडेट नहीं')
        else:
            it['status'] = 'active'
            it['status_reason'] = 'नया अपडेट आया' if (stale and fresh_update) else ''

    # The list page promises "हर लिंक जाँचा गया". A link the board never answered
    # for must not sit there looking checked: keep it visible, but marked.
    for it in items:
        if it['status'] == 'active' and unreachable(it):
            it['status'] = UNVERIFIED
            it['status_reason'] = 'official लिंक अभी नहीं खुल रहा — जाँच बाकी'
    return items


def trim(store, now):
    """The only removal in the feed: hidden items nobody updated for months."""
    today = datetime.date.fromisoformat(now[:10])
    keep = []
    for it in store['items']:
        if it.get('status') == 'hidden' and age_days(it, today) > KEEP_HIDDEN_DAYS:
            continue
        keep.append(it)
    store['items'] = keep
    return store


def visible(store):
    return [i for i in store['items']
            if i.get('status', 'active') in ('active', UNVERIFIED)]
