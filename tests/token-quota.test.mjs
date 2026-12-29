/* Owner order 29 Dec 2026: ek mobile number se ek din me max 3 token.
 * Counter doc id aur ginti ka hisaab yahan test hota hai. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { TOKEN_DAY_LIMIT, nextTokenSeq, tokenCountDocId, tokenQuotaState } from '../firebase/token-quota.js';

test('limit 3 hai', () => {
  assert.equal(TOKEN_DAY_LIMIT, 3);
});

test('counter doc id: date_mobile, saaf kiya hua', () => {
  assert.equal(tokenCountDocId('2026-12-29', '9876543210'), '2026-12-29_9876543210');
  assert.equal(tokenCountDocId('2026-12-29', '98765 43210'), '2026-12-29_9876543210');
  assert.equal(tokenCountDocId('2026-12-29', ''), '');
  assert.equal(tokenCountDocId('', '9876543210'), '');
});

test('quota state: kitne ho chuke, kitne bache, full kab', () => {
  assert.deepEqual(tokenQuotaState(0), { used: 0, limit: 3, left: 3, full: false });
  assert.deepEqual(tokenQuotaState(2), { used: 2, limit: 3, left: 1, full: false });
  assert.deepEqual(tokenQuotaState(3), { used: 3, limit: 3, left: 0, full: true });
  assert.equal(tokenQuotaState(9).full, true, 'limit ke baad bhi full hi rahe');
  assert.equal(tokenQuotaState(undefined).used, 0);
  assert.equal(tokenQuotaState(-4).used, 0);
});

test('agla seq: 1 se shuru, har token par ek aage', () => {
  assert.equal(nextTokenSeq(0), 1);
  assert.equal(nextTokenSeq(1), 2);
  assert.equal(nextTokenSeq(2), 3);
  assert.equal(nextTokenSeq(undefined), 1);
});
