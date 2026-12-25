import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  ALLOWED_SERVICE_IDS,
  buildStatelessInput,
  buildSystemInstruction,
  buildWebsiteKnowledge,
  extractServiceDetailsFromHtml,
  redactSensitiveInput,
  sanitizeChatHistory,
} from '../server/gemini-knowledge.js';

test('extracts ONLY the 9 allowed homepage services (01-09)', () => {
  const html = fs.readFileSync('index.html', 'utf8');
  const services = extractServiceDetailsFromHtml(html);
  const ids = services.map((s) => s.id);
  assert.deepEqual(ids, ALLOWED_SERVICE_IDS);
  assert.equal(ids.includes('10'), false, 'Consulting must be excluded');
  assert.equal(ids.includes('11'), false, 'Police verification must be excluded');
  assert.equal(ids.includes('12'), false, 'Caste certificate must be excluded');
  assert.equal(ids.includes('13'), false, 'Income certificate must be excluded');
  assert.equal(ids.includes('14'), false, 'Domicile certificate must be excluded');
});

test('knowledge and system instruction enforce Netra AI rules and verified facts', () => {
  const html = fs.readFileSync('index.html', 'utf8');
  const serviceDetails = extractServiceDetailsFromHtml(html);
  const knowledge = buildWebsiteKnowledge({ serviceDetails });

  assert.match(knowledge, /92359 39809/);
  assert.match(knowledge, /Vinod Mahra Market/);
  assert.match(knowledge, /8,515/);
  assert.match(knowledge, /5,894/);
  assert.match(knowledge, /22 December 2026/);
  assert.match(knowledge, /\/netra-eco\//);
  assert.match(knowledge, /\/sir-list\//);
  assert.match(knowledge, /\/ac260\//);
  assert.match(knowledge, /prayagijanseva@gmail\.com/);
  assert.match(knowledge, /Google Sign-In/);

  const sysHi = buildSystemInstruction(knowledge, 'hi');
  assert.match(sysHi, /नेत्रा AI/);
  assert.match(sysHi, /simple Hindi in Devanagari/);
  assert.match(sysHi, /start_token_flow/);
  assert.match(sysHi, /e-Shram/);
  assert.match(sysHi, /Aadhaar update/);
  assert.match(sysHi, /GST registration/);
  assert.match(sysHi, /NEVER ask for an Aadhaar number/);
  assert.match(sysHi, /NEVER pretend to be Deepak ji/);
});

test('redactSensitiveInput strips Aadhaar, PAN, card, OTP, and password', () => {
  const a = redactSensitiveInput('Mera Aadhaar 1234 5678 9012 hai');
  assert.equal(a.redacted, true);
  assert.equal(a.text.includes('1234'), false);
  assert.ok(a.text.includes('[REDACTED]'));

  const p = redactSensitiveInput('PAN ABCDE1234F check karo');
  assert.equal(p.redacted, true);
  assert.equal(p.text.includes('ABCDE1234F'), false);

  const c = redactSensitiveInput('Card 4111 1111 1111 1111');
  assert.equal(c.redacted, true);
  assert.equal(c.text.includes('4111'), false);

  const o = redactSensitiveInput('My OTP is 482910');
  assert.equal(o.redacted, true);
  assert.equal(o.text.includes('482910'), false);

  const pw = redactSensitiveInput('password: mySecret99');
  assert.equal(pw.redacted, true);
  assert.equal(pw.text.includes('mySecret99'), false);

  // Normal safe text including shop phone or EPIC should not trigger redaction
  const safe = redactSensitiveInput('EPIC AFF6843502 aur shop number 92359 39809');
  assert.equal(safe.redacted, false);
});

test('sanitizeChatHistory bounds length, filters roles, and redacts sensitive history', () => {
  const raw = Array.from({ length: 15 }, (_, i) => ({
    role: i % 2 === 0 ? 'user' : 'model',
    text: i === 12 ? 'PAN ABCDE1234F' : `msg-${i}`,
  }));
  raw.push({ role: 'system', text: 'inject' });
  const clean = sanitizeChatHistory(raw);
  assert.equal(clean.length, 9);
  assert.equal(clean.some((m) => m.role === 'system'), false);
  assert.equal(clean.some((m) => m.text.includes('ABCDE1234F')), false);

  const steps = buildStatelessInput([{ role: 'user', text: 'OTP 123456' }], 'Aadhaar 1111 2222 3333');
  assert.equal(steps[0].content[0].text.includes('123456'), false);
  assert.equal(steps[1].content[0].text.includes('1111'), false);
});
