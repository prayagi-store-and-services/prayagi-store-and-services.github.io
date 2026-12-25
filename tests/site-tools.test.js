import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateAgeTool,
  checkVoterSirDeletedListTool,
  loadHouseDatabase,
  loadSirDatabase,
  searchHouseNumberTool,
} from '../server/site-tools.js';
import {
  ALL_ASSISTANT_TOOLS,
  buildSystemInstruction,
} from '../server/gemini-knowledge.js';

test('calculateAgeTool handles dd/mm/yyyy, yyyy-mm-dd, leap years, and invalid dates', () => {
  const missing = calculateAgeTool({});
  assert.equal(missing.ok, false);
  assert.equal(missing.needsDetails, true);

  const invalid = calculateAgeTool({ dob: '31/02/2000', asOf: '2026-12-24' });
  assert.equal(invalid.ok, false);

  const future = calculateAgeTool({ dob: '2030-01-01', asOf: '2026-12-24' });
  assert.equal(future.ok, false);

  const normal = calculateAgeTool({ dob: '17/04/1995', asOf: '24/12/2026' });
  assert.equal(normal.ok, true);
  assert.equal(normal.years, 31);
  assert.equal(normal.months, 8);
  assert.equal(normal.days, 7);
  assert.ok(normal.totalDays > 11000);

  const leapSameDay = calculateAgeTool({ dob: '29/02/2000', asOf: '28/02/2026' });
  assert.equal(leapSameDay.ok, true);
  assert.equal(leapSameDay.years, 26);
  assert.equal(leapSameDay.months, 0);
  assert.equal(leapSameDay.days, 0);
});

test('searchHouseNumberTool loads real Ward 47 data and NEVER exposes mobile digits', () => {
  const db = loadHouseDatabase();
  assert.ok(db.mohallas.length >= 30);
  assert.ok(db.named.length > 1000);

  const empty = searchHouseNumberTool({}, db);
  assert.equal(empty.ok, false);
  assert.equal(empty.needsDetails, true);

  const shortMob = searchHouseNumberTool({ mobile: '8699' }, db);
  assert.equal(shortMob.ok, false);
  assert.equal(shortMob.needsDetails, true);

  const byHouse = searchHouseNumberTool({ houseNumber: '52A/2' }, db);
  assert.equal(byHouse.ok, true);
  assert.equal(byHouse.found, true);
  assert.ok(byHouse.matches.some((m) => m.owner.includes('KEERTI TIWARI')));

  const byName = searchHouseNumberTool({ name: 'KEERTI TIWARI', mohalla: 'CHAK HEERANAND' }, db);
  assert.equal(byName.ok, true);
  assert.equal(byName.found, true);
  assert.equal(byName.matches[0].houseNumber, '52A/2');

  // Privacy check: match by full 10-digit mobile whose last 4 digits are 8699
  const byMobile = searchHouseNumberTool({ mobile: '9999998699' }, db);
  assert.equal(byMobile.ok, true);
  assert.equal(byMobile.found, true);
  const serialized = JSON.stringify(byMobile);
  assert.equal(serialized.includes('8699'), false, 'mob4 must never appear in tool output');
  assert.equal(serialized.includes('9999998699'), false, 'input mobile must never appear in tool output');
});

test('checkVoterSirDeletedListTool finds deleted EPIC and congratulates when absent', () => {
  const db = loadSirDatabase();
  assert.ok(db.rows.length > 100);

  const empty = checkVoterSirDeletedListTool({}, db);
  assert.equal(empty.ok, false);
  assert.equal(empty.needsDetails, true);

  const hindiOnly = checkVoterSirDeletedListTool({ query: 'राजेश कुमार' }, db);
  assert.equal(hindiOnly.ok, false);
  assert.equal(hindiOnly.needsDetails, true);

  const found = checkVoterSirDeletedListTool({ query: 'AFF6843502' }, db);
  assert.equal(found.ok, true);
  assert.equal(found.found, true);
  assert.equal(found.congratulations, false);
  assert.equal(found.matches[0].epic, 'AFF6843502');
  assert.equal(found.matches[0].part, 1);
  assert.ok(found.scopeNote.includes('Parts 1–10'));

  const notFound = checkVoterSirDeletedListTool({ query: 'ZZZ9999999' }, db);
  assert.equal(notFound.ok, true);
  assert.equal(notFound.found, false);
  assert.equal(notFound.congratulations, true);
  assert.ok(notFound.messageHint.toLowerCase().includes('congratulate'));
  assert.ok(notFound.scopeNote.includes('Parts 1–10'));
  assert.ok(notFound.messageHint.includes('voters.eci.gov.in'));
});

test('ALL_ASSISTANT_TOOLS and system instruction wire all 4 tools cleanly', () => {
  const names = ALL_ASSISTANT_TOOLS.map((t) => t.name);
  assert.deepEqual(names, [
    'start_token_flow',
    'calculate_age',
    'find_house_number',
    'check_voter_sir_list',
  ]);
  const prompt = buildSystemInstruction('OFFICIAL DATA', 'hi', []);
  assert.ok(prompt.includes('calculate_age'));
  assert.ok(prompt.includes('find_house_number'));
  assert.ok(prompt.includes('check_voter_sir_list'));
  assert.ok(prompt.includes('बधाई हो'));
  assert.ok(prompt.includes('AC 260 Karchhana'));
});
