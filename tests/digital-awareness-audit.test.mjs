/* Digital Awareness — P0/P1 audit ke regression tests (29 Dec 2026).
   Ye sirf static/behavioural guards hain: exam rules (100 prashn, 100 minute,
   50 pass, 2 attempt) aur P0 fixes wapas na toote. Asli backend test nahi hai —
   wo deployed Supabase par alag se chalta hai. */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';

const ROOT = path.resolve(import.meta.dirname, '..');
const DA = path.join(ROOT, 'digital-awareness');
const read = (p) => fs.readFileSync(path.join(DA, p), 'utf8');

const idx = read('index.html');
const backend = read('backend.supabase.js');
const verify = read('verify/index.html');
const cert = read('certificate.html');
const cfg = read('backend.config.js');

test('question bank: 100 unique questions, 25 topics, 4 options each', () => {
  const sandbox = { window: {} };
  vm.runInNewContext(read('questions.js'), sandbox);
  const bank = sandbox.window.QUESTIONS;
  assert.equal(bank.questions.length, 100);
  const ids = new Set(bank.questions.map((q) => q.id));
  assert.equal(ids.size, 100, 'question ids must be unique');
  assert.equal(new Set(bank.questions.map((q) => q.topic)).size, 25);
  for (const q of bank.questions) {
    assert.equal(q.options.length, 4, q.id + ' must have exactly 4 options');
    assert.ok(q.question && q.question.trim().length > 5, q.id + ' has empty Hindi text');
    assert.ok(q.questionEn && q.questionEn.trim().length > 5, q.id + ' has empty English text');
  }
});

test('public bank carries no answer key', () => {
  const sandbox = { window: {} };
  vm.runInNewContext(read('questions.js'), sandbox);
  const raw = JSON.stringify(sandbox.window.QUESTIONS);
  for (const bad of ['"correct"', '"answer"', '"answerKey"', '"isCorrect"']) {
    assert.equal(raw.includes(bad), false, 'answer key leaked in public bank: ' + bad);
  }
});

test('questions.js and questions.json stay in sync (one canonical bank)', () => {
  const sandbox = { window: {} };
  vm.runInNewContext(read('questions.js'), sandbox);
  const js = JSON.stringify(sandbox.window.QUESTIONS);
  const json = JSON.stringify(JSON.parse(read('questions.json')));
  assert.equal(js, json);
});

test('exam rules unchanged (owner approval ke bina nahi badalne chahiye)', () => {
  assert.match(cfg, /mode:\s*'supabase'/);
  assert.match(cfg, /totalMarks:\s*100/);
  assert.match(cfg, /passMarks:\s*50/);
  assert.match(cfg, /examMinutes:\s*100/);
  assert.match(cfg, /maxAttempts:\s*2/);
});

test('no privileged credentials in frontend code', () => {
  for (const [name, src] of [['backend.config.js', cfg], ['backend.supabase.js', backend], ['index.html', idx]]) {
    assert.equal(/service_role|sb_secret|SUPABASE_SERVICE|eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9/.test(src), false, name + ' must not contain a privileged key');
  }
});

test('backend: RPC failures are classified, not swallowed', () => {
  assert.match(backend, /function ApiError\(kind/);
  for (const kind of ["'offline'", "'network'", "'timeout'", "'auth'", "'server'"]) {
    assert.ok(backend.includes(kind), 'missing error kind ' + kind);
  }
  assert.match(backend, /AbortController/);
  assert.match(backend, /RPC_TIMEOUT_MS/);
});

test('backend: resume never turns a network error into "no attempt"', () => {
  const body = backend.slice(backend.indexOf('async function getAttempt'));
  const fn = body.slice(0, body.indexOf('function clearAttempt'));
  assert.equal(/catch\s*\(e\)\s*\{\s*return null/.test(fn), false, 'getAttempt must throw on network failure');
  assert.match(fn, /state: 'active'/);
  assert.match(fn, /state: 'finished'/);
  assert.match(backend, /function clearAttempt/);
});

test('backend: finishAttempt does not forget the attempt by itself', () => {
  const body = backend.slice(backend.indexOf('async function finishAttempt'));
  const fn = body.slice(0, body.indexOf('function demoCorrectKeys'));
  assert.equal(fn.includes('forget()'), false, 'only the result page may clear the attempt id');
});

test('participation: verify page aur certificate par "उत्तीर्ण" server remark se nahi aata', () => {
  const partFn = verify.slice(verify.indexOf('function renderParticipation'), verify.indexOf('async function run('));
  assert.equal(/esc\(c\.remark/.test(partFn), false, 'participation type text must not come from remark');
  assert.match(partFn, /सहभागिता — परीक्षा में भाग लिया/);
  const certPart = cert.slice(cert.indexOf("if (isPart) {"), cert.indexOf("const qr = document.getElementById"));
  assert.match(certPart, /cells\[4\][\s\S]{0,80}सहभागिता — परीक्षा में भाग लिया/);
});

test('poster badge aur gate ek hi baat kehte hain (30 March)', () => {
  const home = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  const poster = fs.readFileSync(path.join(ROOT, 'assets/awareness-poster.js'), 'utf8');
  assert.match(home, /अप-?badge[^>]*>|निःशुल्क · 30 मार्च 2027 तक/);
  assert.match(home, /30 मार्च 2027 तक/);
  assert.match(poster, /2027-03-31T00:00:00\+05:30/);
});

test('certificate: kind missing + koi score nahi => participation (pass default nahi)', () => {
  assert.match(cert, /const isPart = data\.kind === 'participation' \|\|/);
  assert.match(cert, /data\.cert\.score == null \|\| data\.cert\.percent == null/);
});

test('leaderboard: top 10 page + RPC, aur verify link prominent', () => {
  const lb = fs.readFileSync(path.join(DA, 'leaderboard/index.html'), 'utf8');
  assert.match(lb, /leaderboard\/index\.html|/); /* placeholder */
  assert.match(lb, /Backend\.leaderboard\(\)/);
  assert.match(lb, /slice\(0, 10\)/);
  assert.match(backend, /async function leaderboard\(\)/);
  assert.match(backend, /rpc\('leaderboard', \{ p_limit: 10 \}\)/);
  assert.match(idx, /href="leaderboard\/"/);
  assert.match(verify, /leaderboard\//);
  assert.match(cert, /id="mVerify"/);
});

test('participation certificate: server kind ke hisaab se render hota hai', () => {
  assert.match(cert, /data\.kind === 'participation'/);
  assert.match(cert, /सहभागिता प्रमाण पत्र/);
  assert.match(verify, /renderParticipation/);
  assert.match(verify, /सहभागिता प्रमाण पत्र मान्य है/);
  assert.match(idx, /id="partCertBtn"/);
  assert.match(idx, /certificateFor\(Backend\.me\(\)\)/);
});

test('backend: registration record login ID ke bina nahi maangta', () => {
  const body = backend.slice(backend.indexOf('async function getRegistration'));
  const fn = body.slice(0, body.indexOf('async function choosePath'));
  assert.match(fn, /p_login_id: loginId\(\)/, 'get_registration must send the login id');
});

test('backend: verify_cert separates not-found from outage', () => {
  const body = backend.slice(backend.indexOf('async function verifyCert'));
  const fn = body.slice(0, body.indexOf('async function certificateFor'));
  assert.match(fn, /state: 'not_found'/);
  assert.match(fn, /state: 'unavailable'/);
  assert.match(fn, /state: 'unauthorized'/);
});

test('exam page: answer saving is server-confirmed with visible states and retry', () => {
  assert.match(idx, /id="saveBar"/);
  assert.match(idx, /function setSaveState/);
  assert.match(idx, /उत्तर सर्वर पर सेव हो गए/);
  assert.match(idx, /उत्तर सेव नहीं हुए/);
  assert.match(idx, /Math\.pow\(2, SAVE\.tries - 1\)/, 'bounded exponential backoff expected');
  assert.match(idx, /SAVE\.rev\+\+/, 'revision counter expected');
  assert.equal(/\.catch\(\(\)\s*=>\s*\{\}\)/.test(idx), false, 'silent save failure handler must be gone');
});

test('exam page: submission is single-flight and recoverable', () => {
  assert.match(idx, /prayagi\.pendingSub/);
  assert.match(idx, /prayagi\.lastResult/);
  assert.match(idx, /async function finishWithRetry/);
  assert.match(idx, /alreadySubmitted/);
  assert.match(idx, /setSubmitBusy/);
});

test('verify page: four states, and no false "invalid" during outage', () => {
  assert.match(verify, /UNAVAILABLE/);
  assert.match(verify, /UNAUTHORIZED/);
  assert.match(verify, /सत्यापन सेवा अभी उपलब्ध नहीं है/);
  assert.match(verify, /इसका मतलब यह नहीं कि प्रमाण पत्र नकली है|यह <b>नहीं<\/b> कहा जा सकता कि प्रमाण पत्र नकली है/);
  assert.equal(/fatherName/.test(verify), false, 'public verification must not show father name');
});

test('verify page: candidate name is masked', () => {
  const m = verify.match(/function maskName\(n\)\{[\s\S]*?\n\}/);
  assert.ok(m, 'maskName missing');
  const sandbox = {};
  vm.runInNewContext(m[0] + '; result = maskName("सुनील कुमार यादव");', sandbox);
  assert.equal(sandbox.result, 'सुनील क**** य****');
  const sandbox2 = {};
  vm.runInNewContext(m[0] + '; result = maskName("Sunil");', sandbox2);
  assert.equal(sandbox2.result, 'Sunil');
});

test('certificate: production never falls back to the sample certificate', () => {
  assert.match(cert, /function showCertError/);
  assert.match(cert, /function trySessionCert/);
  assert.match(cert, /normaliseId\(rec\.id\) !== wanted/);
  assert.match(cert, /if \(!wanted\)\{ showCertError\('missing'\); return; \}/);
  /* prod branch me ?data= ka content paint nahi hota — sirf id nikalta hai */
  assert.match(cert, /const wantedRaw = p\.get\('id'\) \|\| dataCertId\(p\.get\('data'\)\)/);
});

test('certificate: sample content only reachable in preview mode', () => {
  const i = cert.indexOf("if (!prod) {");
  const j = cert.indexOf('/* ---------- production ---------- */');
  assert.ok(i > 0 && j > i, 'preview/prod split missing');
  const prodBlock = cert.slice(j);
  assert.equal(/data = b64decodeJson/.test(prodBlock), false, 'prod must not decode client payload into the certificate');
});
