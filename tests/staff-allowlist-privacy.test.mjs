/* Security hardening (30 Dec 2026, Q204): public repo/file me staff ke NAAM
 * ya email nahi jane chahiye. Phone + role rehte hain kyunki Firestore na milne
 * par worker ka fallback inhi se chalta hai (aur dono numbers site par pehle se
 * public business numbers hain). Ye test us line ko pin karta hai. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import allowlist from '../data/staff-allowlist.json' with { type: 'json' };

const raw = readFileSync(new URL('../data/staff-allowlist.json', import.meta.url), 'utf8');
const FORBIDDEN = ['name', 'email', 'designation', 'address'];

test('public allowlist me sirf phone + role — koi naam/email nahi', () => {
  const entries = allowlist.staff || [];
  assert.ok(entries.length >= 1, 'kam se kam ek staff entry');
  for (const entry of entries) {
    assert.deepEqual(Object.keys(entry).sort(), ['phone', 'role'], `entry keys: ${JSON.stringify(entry)}`);
    assert.match(entry.phone, /^[6-9][0-9]{9}$/, '10 digit mobile');
    assert.ok(['admin', 'staff'].includes(entry.role), 'role admin ya staff');
  }
});

test('file me koi PII key nahi (raw text par bhi)', () => {
  for (const key of FORBIDDEN) {
    assert.ok(!new RegExp(`"${key}"\\s*:`).test(raw), `"${key}" key file me nahi honi chahiye`);
  }
  assert.ok(!/@[a-z0-9.-]+\.[a-z]{2,}/i.test(raw), 'koi email address nahi');
});

test('site ka hardcoded mirror allowlist ke numbers se match karta hai', () => {
  const core = readFileSync(new URL('../firebase/core.js', import.meta.url), 'utf8');
  const m = core.match(/STAFF_OTP_PHONES\s*=\s*Object\.freeze\(\[([^\]]*)\]\)/);
  assert.ok(m, 'core.js me STAFF_OTP_PHONES mila');
  const mirror = [...m[1].matchAll(/'(\d{10})'/g)].map((x) => x[1]).sort();
  const phones = (allowlist.staff || []).map((s) => s.phone).sort();
  assert.deepEqual(mirror, phones, 'mirror aur allowlist same numbers');
});

test('worker fallback naam ke bina bhi chalta hai', () => {
  const src = readFileSync(new URL('../workers/prayagi-otp/src/index.js', import.meta.url), 'utf8');
  assert.match(src, /name: String\(s\.name \|\| ''\)/, 'fallback name optional');
  assert.match(src, /category: String\(s\.role \|\| ''\)/, 'fallback role optional');
});
