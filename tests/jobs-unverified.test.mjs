/* Owner order 1 Jan 2027: jobs page kehta hai "हर लिंक जाँचा गया", par ek card
 * aisa chadh gaya jiska link kisi bhi network se nahi khula (bot ne khud
 * status 0 likha) — phir bhi status "active". Ye test pin karta hai:
 *   1. board ne bilkul jawab na diya ho (status 0) -> item "unverified", page
 *      par "लिंक जाँच बाकी" tag, aur koi jhootha "active" nahi.
 *   2. 403/401 (bot ko rok diya, page insaan ke liye zinda hai) -> "active" hi
 *      rahe. 200 par galat content bhi isi tarah "active" rahe — ye dono
 *      "link nahi khula" nahi hain.
 *   3. abhi ke data me wo do iroams admit-card items unverified hain.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';

const PY = `
import json, sys
sys.path.insert(0, 'scripts')
import jobs_lifecycle as L

def item(status, url='https://x.example/a'):
    return {'id': 'x', 'title': 't', 'org': 'o', 'category': 'admit',
            'url': url, 'first_seen': '2027-01-01T10:00:00+05:30',
            'published': None, 'expires_on': None, 'updates': [],
            'status': 'active', 'status_reason': '',
            'verify': {'notice': {'url': url, 'status': status, 'ok': status == 200}}}

now = '2027-01-01T10:00:00+05:30'
def run(st):
    store = {'items': [item(st)]}
    L.stamp(store, now)
    return store['items'][0]['status'], store['items'][0]['status_reason']

print(json.dumps({
    'zero': run(0),
    'blocked': run(403),
    'gone': run(404),
    'fine': run(200),
    'visible_zero': [i['status'] for i in L.visible({'items': [
        dict(item(0), status='unverified')]})],
}))
`;
const out = JSON.parse(execFileSync('python3', ['-c', PY], { encoding: 'utf8' }));

test('board ne jawab hi nahi diya (status 0) -> unverified, active nahi', () => {
  assert.equal(out.zero[0], 'unverified', 'status 0 par item unverified hona chahiye');
  assert.match(out.zero[1], /नहीं खुल रहा/, 'wajah page par likhi honi chahiye');
});

test('403 (bot ko roka, page zinda) -> active hi rahe', () => {
  assert.equal(out.blocked[0], 'active', '403 ko "link nahi khula" nahi maanna');
});

test('404 (board khud kehta hai page gaya) -> active/hidden lifecycle par chhodo, unverified nahi', () => {
  assert.notEqual(out.gone[0], 'unverified', '404 dead hai, unverified nahi');
});

test('200 theek -> active', () => {
  assert.equal(out.fine[0], 'active');
});

test('unverified item site par dikhta hai (gayab nahi hota)', () => {
  assert.deepEqual(out.visible_zero, ['unverified'], 'unverified item visible list me ho');
});

const store = JSON.parse(readFileSync('data/jobs.json', 'utf8'));
const list = readFileSync('jobs/index.html', 'utf8');
const iroams = store.items.filter((i) => String(i.url).includes('admitcards.iroams.com'));

test('dono iroams admit-card items unverified hain', () => {
  assert.ok(iroams.length >= 2, 'iroams items data me hain');
  for (const it of iroams) {
    assert.equal(it.status, 'unverified', `unverified hona chahiye: ${it.id}`);
    assert.ok(it.status_reason.includes('नहीं खुल रहा'), `wajah likhi honi chahiye: ${it.id}`);
  }
});

test('list page par unverified card par "लिंक जाँच बाकी" tag hai', () => {
  assert.ok(list.includes('लिंक जाँच बाकी'), 'tag list page par nahi mila');
  const flagged = (list.match(/jobs-flag/g) || []).length;
  assert.equal(flagged, iroams.length, `tag sirf unverified cards par: ${flagged}`);
});
