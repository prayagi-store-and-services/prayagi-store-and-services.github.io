/* =====================================================================
   SUPABASE BACKEND ADAPTER  —  production ke liye
   ---------------------------------------------------------------------
   Yahan koi answer key nahi hai. Sab kuch server par (Postgres functions,
   security definer) hota hai; browser sirf RPC call karta hai:

     rpc start_attempt(p_candidate)  -> {id, deadlineAt, questions[]}
     rpc get_attempt(p_id)           -> attempt | null
     rpc save_attempt(p_id, p_state) -> void
     rpc finish_attempt(p_id, p_answers, p_locked, p_auto)
                                     -> {score,total,percent,pass,grade,remark,
                                         certId,issueDate,review[]}
     rpc verify_cert(p_id)           -> certificate | null

   SQL: server/supabase/schema.sql  (ek baar Supabase SQL editor me chalayein)
   Bank seed: server/supabase/seed_questions.sql

   Contract bilkul backend.local.js jaisa hai, isliye index.html ko farak
   nahi padta. Cloudflare Worker par shift karna ho to isi file ka naam
   backend.worker.js rakh kar wahi 6 method likh dein.

   29 Dec 2026 — P0 audit ke baad is file me teen cheezein badli hain:
   1) rpc() ab har failure ko saaf "kind" ke saath phenkta hai (offline /
      network / timeout / auth / server / config). Caller chup-chaap nigal
      nahi sakta, isliye "save ho gaya" jhooth me nahi dikhta.
   2) getAttempt() ab {state:'active'|'finished'|'none', attempt} deta hai aur
      network fail par phenkta hai — pehle wo null lautata tha, jisse page
      reload par exam gum dikhta tha aur naya attempt shuru ho sakta tha.
   3) finishAttempt() attempt id ko khud nahi bhoolta. Result page par
      pahunchne ke baad index.html clearAttempt() bulata hai. Isse response
      kho jane par bhi attempt ka rasta band nahi hota.
   ===================================================================== */
window.Backend = (function () {
  const CFG = window.BACKEND_CONFIG || {};
  const BASE = String(CFG.supabaseUrl || '').replace(/\/+$/, '');
  const KEY = CFG.supabaseAnonKey || '';
  const CUR_KEY = 'prayagi.currentAttempt';   /* resume ke liye sirf attempt id */
  const ME_KEY = 'prayagi.me';                /* login: 10 ank ka mobile */
  const DURATION_SEC = 100 * 60;              /* server bhi yahi deadline set karta hai (app_config.exam_minutes) */
  const RPC_TIMEOUT_MS = 20000;               /* isse zyada latakna = network problem */

  function ready() {
    return !!(BASE && KEY);
  }

  /* ---------- error kinds: caller ko pata ho kya hua ---------- */
  function ApiError(kind, message, status, code) {
    const e = new Error(message || kind);
    e.name = 'ApiError';
    e.kind = kind;              /* offline | network | timeout | auth | server | config */
    e.status = status || 0;
    e.code = code || '';
    return e;
  }

  function isOnline() {
    try { return navigator.onLine !== false; } catch (e) { return true; }
  }

  async function rpc(fn, args) {
    if (!ready()) throw ApiError('config', 'Supabase config adhoora hai (backend.config.js me supabaseUrl/supabaseAnonKey daalein)');
    if (!isOnline()) throw ApiError('offline', 'इंटरनेट बंद है');

    const ctl = (typeof AbortController === 'function') ? new AbortController() : null;
    const timer = ctl ? setTimeout(() => { try { ctl.abort(); } catch (e) {} }, RPC_TIMEOUT_MS) : null;
    let r, text;
    try {
      r = await fetch(BASE + '/rest/v1/rpc/' + fn, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'apikey': KEY,
          'authorization': 'Bearer ' + KEY
        },
        body: JSON.stringify(args || {}),
        signal: ctl ? ctl.signal : undefined
      });
      text = await r.text();
    } catch (e) {
      const aborted = e && (e.name === 'AbortError');
      if (aborted) throw ApiError('timeout', 'सर्वर ने समय पर जवाब नहीं दिया');
      throw ApiError(isOnline() ? 'network' : 'offline', 'सर्वर से संपर्क नहीं हो पाया');
    } finally {
      if (timer) clearTimeout(timer);
    }

    let data = null;
    try { data = text ? JSON.parse(text) : null; } catch (e) {}
    if (!r.ok) {
      const msg = (data && (data.message || data.hint || data.details)) || ('backend error ' + r.status);
      const kind = (r.status === 401 || r.status === 403) ? 'auth' : 'server';
      throw ApiError(kind, msg, r.status, (data && data.code) || '');
    }
    return data;
  }

  /* ---------- privacy-safe event log (koi mobile/naam/OTP nahi) ---------- */
  const LOG_KEY = 'prayagi.eventLog';
  const LOG_MAX = 40;
  function logEvent(kind, detail) {
    try {
      const row = { at: Date.now(), kind: String(kind || 'event').slice(0, 40), detail: {} };
      const d = detail || {};
      ['code', 'status', 'try', 'rpc', 'phase', 'ms'].forEach((k) => {
        if (d[k] != null && ['string', 'number', 'boolean'].indexOf(typeof d[k]) !== -1) {
          row.detail[k] = String(d[k]).slice(0, 60);
        }
      });
      const list = JSON.parse(localStorage.getItem(LOG_KEY) || '[]');
      list.push(row);
      while (list.length > LOG_MAX) list.shift();
      localStorage.setItem(LOG_KEY, JSON.stringify(list));
    } catch (e) {}
  }
  function health() {
    let list = [];
    try { list = JSON.parse(localStorage.getItem(LOG_KEY) || '[]'); } catch (e) {}
    const fail = list.filter((x) => /fail|error/i.test(x.kind || ''));
    return { total: list.length, failures: fail.length, last: list.slice(-6) };
  }

  function loginId() { try { return localStorage.getItem('prayagi.loginid') || null; } catch (e) { return null; } }
  function setLoginId(v) { try { localStorage.setItem('prayagi.loginid', v || ''); } catch (e) {} }

  function me() { try { return localStorage.getItem(ME_KEY) || null; } catch (e) { return null; } }
  function setMe(m) { try { localStorage.setItem(ME_KEY, String(m || '')); } catch (e) {} }

  function remember(id) { try { localStorage.setItem(CUR_KEY, id); } catch (e) {} }
  function forget() { try { localStorage.removeItem(CUR_KEY); } catch (e) {} }
  function remembered() { try { return localStorage.getItem(CUR_KEY); } catch (e) { return null; } }

  /* registration / login (OTP Q113 ke baad: yahan verify_otp() judega) */
  async function register(mobile, name, father, otp) {
    const r = await rpc('register_candidate', { p_mobile: mobile, p_name: name, p_father: father, p_otp: otp || null });
    if (r && !r.error) setMe(r.mobile);
    return r;
  }
  /* 29 Dec: record sirf tab milta hai jab mobile ke saath uska 6-ank login ID
     bhi jaye. Server par bina login ID wala rasta band hai (get_registration
     ka 1-argument version null lautata hai), isliye yahan p_login_id bhejna
     zaroori hai. */
  async function getRegistration(mobile) {
    return rpc('get_registration', { p_mobile: mobile || me(), p_login_id: loginId() });
  }
  async function choosePath(mobile, path) {
    return rpc('choose_path', { p_mobile: mobile || me(), p_path: path });
  }

  async function examAccess() {
    return rpc('exam_access', { p_mobile: me() });
  }

  /* maanav satyapan: challenge server banata hai, token se hi paper khulta hai */
  async function issueHumanCheck() {
    return rpc('issue_human_check', {});
  }
  async function verifyHumanCheck(id, answer) {
    return rpc('verify_human_check', { p_id: id, p_answer: String(answer == null ? '' : answer) });
  }
  /* naya tab / app switch — ginti server par (refresh se reset nahi) */
  async function addViolation(id) {
    return rpc('add_violation', { p_id: id });
  }
  /* site live control (server par) */
  /* ---- staff: PIN server par (staff_auth.pin_hash), browser me sirf token ---- */
  let STAFF_TOK = null;   /* sirf memory me; page band = token gaya */
  async function staffLogin(pin) {
    const r = await rpc('staff_login', { p_pin: String(pin || '') });
    if (r && r.ok && r.token) STAFF_TOK = r.token;
    return r;
  }
  async function staffLogout() {
    const t = STAFF_TOK; STAFF_TOK = null;
    if (t) { try { await rpc('staff_logout', { p_token: t }); } catch (e) {} }
    return { ok: true };
  }
  function staffIn() { return !!STAFF_TOK; }

  /* site live flag SIRF server par (app_config.live) — localStorage ka koi rasta nahi */
  async function siteState() { return rpc('site_state', {}); }

  /* seva ki tareekhein (registration/exam last date) server se */
  async function serviceStatus() { return rpc('service_status', {}); }
  async function setLanguage(mobile, lang) { return rpc('set_language', { p_mobile: mobile || me(), p_lang: String(lang || 'hi') }); }
  async function goLive(confirmed) { return rpc('go_live', { p_confirm: !!confirmed, p_token: STAFF_TOK }); }

  /* staff: block list + block hatana (reason ke saath, log server par) */
  async function listBlocked() {
    return rpc('list_blocked', { p_token: STAFF_TOK });
  }
  async function unblockCandidate(mobile, reason, by) {
    return rpc('unblock_candidate', { p_mobile: mobile, p_reason: reason || null, p_by: by || 'staff', p_token: STAFF_TOK });
  }
  function unblockLog() { return []; }   /* live me log table se padha jayega */

  async function startAttempt(candidate, humanToken) {
    const a = await rpc('start_attempt', { p_candidate: candidate || {}, p_mobile: me(), p_token: humanToken || null });
    if (a && a.id) remember(a.id);
    return a;   /* {error:'exam_locked', reason, ...} bhi aa sakta hai */
  }

  /* getAttempt: {state:'active', attempt} | {state:'finished'} | {state:'none'}
     Network/timeout par PHENKTA hai (null nahi) — warna page reload par exam
     gum dikhta hai aur candidate naya attempt shuru kar deta hai. */
  async function getAttempt() {
    const id = remembered();
    if (!id) return { state: 'none' };
    const a = await rpc('get_attempt', { p_id: id });     /* fail = throw */
    if (!a) { return { state: 'none' }; }                 /* server ke paas is id ka record nahi */
    if (a.finished) { return { state: 'finished' }; }
    if (!a.questions) { return { state: 'none' }; }
    return { state: 'active', attempt: a };
  }

  function clearAttempt() { forget(); }

  /* saveAnswers: sirf tab resolve hota hai jab server ne 200 diya ho.
     rev client ka revision number hai — server ise state ke andar rakhta hai,
     isliye out-of-order save purana snapshot wapas nahi likh sakta. */
  async function saveAnswers(id, payload) {
    if (!id) throw ApiError('config', 'attempt id nahi hai');
    const body = payload || {};
    await rpc('save_attempt', { p_id: id, p_state: body });
    return { ok: true, rev: body.rev || 0 };
  }

  /* finishAttempt: error par attempt id nahi bhoolta (recovery ke liye) */
  async function finishAttempt(id, payload) {
    const res = await rpc('finish_attempt', {
      p_id: id,
      p_answers: (payload && payload.answers) || {},
      p_locked: (payload && payload.locked) || {},
      p_auto: !!(payload && payload.auto),
      p_mobile: me()
    });
    return res;
  }

  /* Supabase mode me demo/screenshot hook nahi chalta (key browser me nahi hai) */
  function demoCorrectKeys() { return {}; }
  function demoLearnAnswers() { return {}; }

  /* verifyCert: {state:'verified'|'not_found'|'unavailable'|'unauthorized', cert}
     Server fail par 'not_found' NAHI lautata — warna nakli ka message galat
     chhap jata hai. */
  async function verifyCert(id) {
    try {
      const c = await rpc('verify_cert', { p_id: String(id || '').trim().toUpperCase() });
      if (!c) return { state: 'not_found', cert: null };
      if (c.error) return { state: 'not_found', cert: null };
      return { state: 'verified', cert: c };
    } catch (e) {
      logEvent('verify_failed', { kind: e && e.kind, status: e && e.status, rpc: 'verify_cert' });
      if (e && e.kind === 'auth') return { state: 'unauthorized', cert: null };
      return { state: 'unavailable', cert: null, reason: (e && e.kind) || 'error' };
    }
  }

  /* certificate: login ke baad, apna certificate (certificate ID nahi maangte) */
  async function certificateFor(mobile) {
    return rpc('certificate_for', { p_mobile: mobile || me(), p_login_id: loginId() });
  }

  /* ---- login = mobile + 6 ank registration ID (Q115) ---- */
  async function lookupMobile(mobile) {
    return rpc('lookup_mobile', { p_mobile: mobile });
  }

  async function loginWithId(mobile, loginIdGiven) {
    const r = await rpc('login_with_id', { p_mobile: mobile, p_login_id: String(loginIdGiven || '').trim() });
    if (r && !r.error && r.loginId) { setMe(r.mobile || mobile); setLoginId(r.loginId); }
    return r;
  }

  /* "ID bhool gaye?" — OTP sirf isi raste par (Fast2SMS, abhi wired nahi) */
  async function requestLoginOtp(mobile) {
    return rpc('request_login_otp', { p_mobile: mobile });
  }

  async function verifyLoginOtp(mobile, otp) {
    return rpc('verify_login_otp', { p_mobile: mobile, p_otp: otp });
  }

  /* learning: topic page kholna = padh liya (server par) */
  async function learningProgress() {
    return rpc('learning_progress', { p_mobile: me() });
  }

  async function markTopicRead(topicId) {
    return rpc('mark_topic_read', { p_mobile: me(), p_topic: String(topicId || '') });
  }

  /* practice sawaal: optional abhyas */
  async function checkPractice(topicId, answers) {
    return rpc('check_practice', {
      p_mobile: me(),
      p_topic: String(topicId || ''),
      p_answers: answers || {}
    });
  }

  /* top 10 leaderboard (server par best-score se banti hai, koi mobile nahi) */
  async function leaderboard() {
    const r = await rpc('leaderboard', { p_limit: 10 });
    return Array.isArray(r) ? r : [];
  }

  async function retakeState() {
    return rpc('retake_state', { p_mobile: me() });
  }

  return { mode: 'supabase', DURATION_SEC, ready, staffLogin, staffLogout, staffIn, siteState, serviceStatus, setLanguage, goLive, issueHumanCheck, verifyHumanCheck, addViolation, listBlocked, unblockCandidate, unblockLog, startAttempt, getAttempt, clearAttempt, saveAnswers, finishAttempt,
           demoCorrectKeys, demoLearnAnswers, verifyCert, certificateFor,
    lookupMobile, loginWithId, requestLoginOtp, verifyLoginOtp, loginId,
           register, getRegistration, choosePath, me, setMe,
           learningProgress, markTopicRead, checkPractice, retakeState, examAccess, leaderboard,
           logEvent, health };
})();
