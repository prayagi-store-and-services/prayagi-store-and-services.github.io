/* Server-side website tool handlers for the Gemini assistant:
 * 1. Age Calculator (reuses assets/age-calc.js single source of truth)
 * 2. House Number Finder (loads house-number/house-records.js; NEVER exposes mobile digits)
 * 3. Voter ID / SIR Deleted List Check (loads sir-list/data.js; AC 260 Karchhana Parts 1–10)
 */
import fs from 'fs';
import path from 'path';
import vm from 'vm';
import { fileURLToPath } from 'url';
import { formatIstDate } from '../firebase/domain.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');

function loadAgeCalc() {
  const fullPath = path.join(ROOT_DIR, 'assets', 'age-calc.js');
  const code = fs.readFileSync(fullPath, 'utf8');
  const mod = { exports: {} };
  vm.runInNewContext(code, { module: mod, exports: mod.exports }, { timeout: 1000, filename: 'assets/age-calc.js' });
  return mod.exports;
}

const ageCalc = loadAgeCalc();

const HON = new Set([
  'SMT', 'SH', 'SHRI', 'SRI', 'LATE', 'MO', 'MOHD', 'MOHAMMAD',
  'DR', 'MS', 'MR', 'KU', 'KUMARI',
]);

function alpha(s) {
  return String(s || '').toUpperCase().replace(/[^A-Z]/g, '');
}
function alnum(s) {
  return String(s || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
}
function digits(s) {
  return String(s || '').replace(/\D/g, '');
}
function words(s) {
  return String(s || '').trim().split(/\s+/).filter(Boolean);
}
function stripHon(list) {
  return list.filter((w) => !HON.has(alpha(w)));
}
function houseWordHit(typed, word) {
  const t = alpha(typed);
  const w = alpha(word);
  return Boolean(t && w && w.indexOf(t) === 0);
}
function houseNameHit(tokens, name) {
  const nw = stripHon(words(name));
  const tw = stripHon(tokens);
  if (!nw.length || !tw.length || tw.length > nw.length) return false;
  for (let i = 0; i < tw.length; i++) {
    if (!houseWordHit(tw[i], nw[i])) return false;
  }
  return true;
}
function houseFatherHit(tokens, father) {
  const w = String(father || '').toUpperCase().split(/[^A-Z\u0900-\u097F]+/).filter(Boolean);
  if (!w.length || !tokens.length) return false;
  for (let i = 0; i < tokens.length; i++) {
    const t = alpha(tokens[i]);
    if (!t) continue;
    if (!w.some((fw) => fw.indexOf(t) === 0)) return false;
  }
  return true;
}

function maskLen(maskWord) {
  return String(maskWord || '').replace(/[^A-Za-z\u2022]/g, '').length;
}
function firstLetter(maskWord) {
  return String(maskWord || '').replace(/[^A-Za-z]/g, '').charAt(0).toUpperCase();
}
function sirWordHit(typed, masked) {
  const t = alpha(typed);
  const ml = maskLen(masked);
  if (!t || !ml) return false;
  return t.charAt(0) === firstLetter(masked) && t.length === ml;
}
function sirNameHit(typedTokens, mask) {
  const mw = words(mask);
  if (!mw.length) return false;
  if (typedTokens.length === mw.length) {
    for (let i = 0; i < mw.length; i++) {
      if (!sirWordHit(typedTokens[i], mw[i])) return false;
    }
    return true;
  }
  const joined = alpha(typedTokens.join(''));
  const total = mw.reduce((acc, part) => acc + maskLen(part), 0);
  if (!joined || !total) return false;
  return joined.charAt(0) === firstLetter(mw[0]) && joined.length === total;
}

function loadWindowScript(relPath, requiredKeys) {
  const fullPath = path.join(ROOT_DIR, relPath);
  const code = fs.readFileSync(fullPath, 'utf8');
  const sandbox = { window: {} };
  vm.runInNewContext(code, sandbox, { timeout: 2500, filename: relPath });
  const out = {};
  for (const key of requiredKeys) {
    out[key] = sandbox.window[key];
  }
  return out;
}

let cachedHouseDb = null;
let cachedSirDb = null;

export function loadHouseDatabase() {
  if (cachedHouseDb) return cachedHouseDb;
  const loaded = loadWindowScript('house-number/house-records.js', [
    'MUNSHI_SYNC',
    'MUNSHI_MOHALLAS',
    'MUNSHI_NAMED',
    'MUNSHI_AGYAT',
  ]);
  cachedHouseDb = {
    syncDate: String(loaded.MUNSHI_SYNC || 'Unknown'),
    mohallas: Array.isArray(loaded.MUNSHI_MOHALLAS) ? loaded.MUNSHI_MOHALLAS : [],
    named: Array.isArray(loaded.MUNSHI_NAMED) ? loaded.MUNSHI_NAMED : [],
    agyat: Array.isArray(loaded.MUNSHI_AGYAT) ? loaded.MUNSHI_AGYAT : [],
  };
  return cachedHouseDb;
}

export function loadSirDatabase() {
  if (cachedSirDb) return cachedSirDb;
  const loaded = loadWindowScript('sir-list/data.js', [
    'SIR_ROWS',
    'SIR_RELS',
    'SIR_REASONS',
    'SIR_REL_HI',
    'SIR_REASON_HI',
  ]);
  cachedSirDb = {
    rows: Array.isArray(loaded.SIR_ROWS) ? loaded.SIR_ROWS : [],
    rels: Array.isArray(loaded.SIR_RELS) ? loaded.SIR_RELS : [],
    reasons: Array.isArray(loaded.SIR_REASONS) ? loaded.SIR_REASONS : [],
    relHi: loaded.SIR_REL_HI && typeof loaded.SIR_REL_HI === 'object' ? loaded.SIR_REL_HI : {},
    reasonHi: loaded.SIR_REASON_HI && typeof loaded.SIR_REASON_HI === 'object' ? loaded.SIR_REASON_HI : {},
  };
  return cachedSirDb;
}

function formatDateYmd(date) {
  const y = String(date.getFullYear()).padStart(4, '0');
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function calculateAgeTool(args = {}, now = new Date()) {
  const rawDob = String(args?.dob || '').trim();
  if (!rawDob) {
    return {
      ok: false,
      needsDetails: true,
      error: 'Please ask the user for their date of birth in dd/mm/yyyy or yyyy-mm-dd format.',
    };
  }
  const dob = ageCalc.parseInput(rawDob);
  if (!dob || Number.isNaN(dob.getTime())) {
    return {
      ok: false,
      error: `Invalid date of birth "${rawDob}". Please ask for a valid calendar date in dd/mm/yyyy or yyyy-mm-dd format.`,
    };
  }

  let today = null;
  if (args?.asOf) {
    const parsedAsOf = ageCalc.parseInput(String(args.asOf).trim());
    if (!parsedAsOf || Number.isNaN(parsedAsOf.getTime())) {
      return { ok: false, error: `Invalid reference date "${args.asOf}".` };
    }
    today = parsedAsOf;
  } else {
    const todayKey = formatIstDate(now);
    today = ageCalc.parseInput(todayKey);
  }

  const res = ageCalc.computeAge(dob, today);
  if (!res.ok) {
    return {
      ok: false,
      error: res.error === 'future'
        ? `Date of birth (${formatDateYmd(dob)}) cannot be after ${formatDateYmd(today)}.`
        : 'Could not compute age for the provided date.',
    };
  }

  return {
    ok: true,
    dob: formatDateYmd(dob),
    asOf: formatDateYmd(today),
    years: res.years,
    months: res.months,
    days: res.days,
    totalDays: res.totalDays,
    ruleNote: 'If born on 29 Feb, birthdays in non-leap years are counted on 28 Feb (same rule as the website age calculator).',
  };
}

export function searchHouseNumberTool(args = {}, db = loadHouseDatabase()) {
  const name = String(args?.name || '').trim().slice(0, 80);
  const father = String(args?.father || '').trim().slice(0, 80);
  const mohallaQuery = String(args?.mohalla || '').trim().slice(0, 80);
  const houseNumber = String(args?.houseNumber || '').trim().slice(0, 40);
  const propertyNumber = String(args?.propertyNumber || '').trim().slice(0, 40);
  const mobile = String(args?.mobile || '').trim().slice(0, 20);

  if (!name && !father && !houseNumber && !propertyNumber && !mobile && !mohallaQuery) {
    return {
      ok: false,
      needsDetails: true,
      error: 'Ask the user for at least one search detail: owner name (in English letters), optional father/husband name, mohalla, house number, property number, or full 10-digit mobile number.',
    };
  }

  if (mobile && digits(mobile).length !== 10) {
    return {
      ok: false,
      needsDetails: true,
      error: 'For mobile number search, the user must provide a complete 10-digit mobile number (used internally for last-4 matching only and never displayed).',
    };
  }

  // Filter mohalla indices if user mentioned one
  let allowedMohallas = null;
  if (mohallaQuery) {
    const mq = mohallaQuery.toUpperCase();
    const matched = [];
    for (let i = 0; i < db.mohallas.length; i++) {
      if (String(db.mohallas[i]).toUpperCase().includes(mq)) matched.push(i);
    }
    if (matched.length === 0) {
      return {
        ok: true,
        found: false,
        totalMatches: 0,
        mohallaSuggestions: db.mohallas.slice(0, 12),
        note: `No mohalla matched "${mohallaQuery}" in Ward 47 Arail. Try searching without the mohalla filter or pick a closer spelling.`,
      };
    }
    allowedMohallas = new Set(matched);
  }

  const nameTokens = name ? name.toUpperCase().split(/\s+/).filter(Boolean) : [];
  const fatherTokens = father ? father.toUpperCase().split(/\s+/).filter(Boolean) : [];
  const targetHouse = houseNumber ? alnum(houseNumber) : '';
  const targetProp = propertyNumber ? alnum(propertyNumber) : '';
  const mobileDigits = mobile ? digits(mobile) : '';
  const mobileLast4 = mobileDigits.length === 10 ? mobileDigits.slice(-4) : '';

  const exact = [];
  const partial = [];

  const checkRow = (r, isAgyat) => {
    const mi = r[0];
    if (allowedMohallas && !allowedMohallas.has(mi)) return;

    const rHouse = String(r[1] || '');
    const rProp = String(isAgyat ? r[2] : r[4] || '');
    const rOwner = isAgyat ? '' : String(r[2] || '');
    const rFather = isAgyat ? '' : String(r[3] || '');
    const rMob4 = String(isAgyat ? r[3] : r[5] || '');

    if (fatherTokens.length && (isAgyat || !houseFatherHit(fatherTokens, rFather))) return;
    if (nameTokens.length && (isAgyat || !houseNameHit(nameTokens, rOwner))) return;
    if (mobileLast4 && (!rMob4 || rMob4.slice(-4) !== mobileLast4)) return;

    let isExactNum = false;
    if (targetHouse) {
      const nh = alnum(rHouse);
      if (nh === targetHouse) isExactNum = true;
      else if (!nh.includes(targetHouse)) return;
    }
    if (targetProp) {
      const np = alnum(rProp);
      if (np === targetProp) isExactNum = true;
      else if (!np.includes(targetProp)) return;
    }

    // NEVER include rMob4 in any returned object.
    const item = {
      mohalla: db.mohallas[mi] || 'Unknown',
      houseNumber: rHouse || 'Unavailable',
      owner: isAgyat ? 'Not recorded by PMC (Agyat)' : (rOwner || 'Unavailable'),
      fatherOrHusband: isAgyat ? 'Unavailable' : (rFather || 'Unavailable'),
      propertyNumber: rProp || 'Unavailable',
    };

    if (isExactNum) exact.push(item);
    else partial.push(item);
  };

  for (let i = 0; i < db.named.length; i++) checkRow(db.named[i], false);
  for (let i = 0; i < db.agyat.length; i++) checkRow(db.agyat[i], true);

  const combined = exact.length > 0 ? exact : partial;
  const maxShow = 10;

  return {
    ok: true,
    found: combined.length > 0,
    ward: 'Ward 47 Arail (Zone 5 Naini), Prayagraj Nagar Nigam',
    syncDate: db.syncDate,
    totalMatches: combined.length,
    showing: Math.min(combined.length, maxShow),
    truncated: combined.length > maxShow,
    matches: combined.slice(0, maxShow),
    privacyNote: 'Mobile numbers are matched internally on the last 4 digits only and are NEVER displayed.',
    sourceNote: combined.length === 0
      ? 'No matching record found in Ward 47 Arail municipal tax data. Check spelling, try searching by house number or owner name + mohalla, or visit /house-number/ or the shop counter.'
      : undefined,
  };
}

export function checkVoterSirDeletedListTool(args = {}, db = loadSirDatabase()) {
  const rawQuery = String(args?.query || '').trim().slice(0, 80);
  const rawPart = Number.parseInt(String(args?.part || ''), 10);
  const part = Number.isFinite(rawPart) && rawPart >= 1 && rawPart <= 10 ? rawPart : 0;

  if (!rawQuery) {
    return {
      ok: false,
      needsDetails: true,
      error: 'Ask the user for their EPIC number (recommended, e.g. AFF6843502) or their name in English letters (plus optional Part number 1–10).',
    };
  }

  const up = rawQuery.toUpperCase();
  const looksEpic = /[0-9]/.test(up) && /^[A-Z0-9\/\s]+$/.test(up);
  const hasEnglishLetters = /[A-Z]/.test(up);

  if (!looksEpic && !hasEnglishLetters) {
    return {
      ok: false,
      needsDetails: true,
      error: 'This voter list stores masked English spellings only. Please ask the user for their name in English letters (e.g. Rajesh Kumar) or their EPIC number (e.g. AFF6843502).',
    };
  }

  const ql = alnum(up);
  const tokens = up.split(/\s+/).filter(Boolean);
  const matches = [];

  for (let i = 0; i < db.rows.length; i++) {
    const r = db.rows[i];
    if (part && r[0] !== part) continue;
    let hit = false;
    if (looksEpic) {
      const e = alnum(r[2]);
      if (e === ql || (ql.length >= 3 && e.includes(ql))) hit = true;
    } else if (hasEnglishLetters) {
      if (sirNameHit(tokens, r[3]) || sirNameHit(tokens, r[4])) hit = true;
    }
    if (hit) matches.push(r);
  }

  const scopeNote = 'This SIR deleted (cut) voter list covers AC 260 Karchhana, Parts 1–10 only and may be incomplete.';

  if (matches.length === 0) {
    return {
      ok: true,
      found: false,
      congratulations: true,
      mode: looksEpic ? 'epic' : 'name',
      query: rawQuery,
      part: part || 'all (1-10)',
      totalMatches: 0,
      scopeNote,
      messageHint: 'Congratulate the user warmly! Their name/EPIC was NOT found in this deleted (cut) voter list. Also remind them truthfully that this file only covers AC 260 Karchhana Parts 1–10 and may be incomplete, so they should still double-check on voters.eci.gov.in or at Prayagi Store & Services counter for final confirmation.',
    };
  }

  const maxShow = 10;
  const formatted = matches.slice(0, maxShow).map((r) => {
    const relKey = db.rels[r[5]] || '';
    const reasonKey = db.reasons[r[6]] || '';
    return {
      part: r[0],
      serial: r[1],
      epic: r[2],
      nameMasked: r[3],
      relativeMasked: r[4] || '—',
      relationEn: relKey || '—',
      relationHi: db.relHi[relKey] || '—',
      reasonEn: reasonKey || '—',
      reasonHi: db.reasonHi[reasonKey] || '—',
    };
  });

  return {
    ok: true,
    found: true,
    congratulations: false,
    mode: looksEpic ? 'epic' : 'name',
    query: rawQuery,
    part: part || 'all (1-10)',
    totalMatches: matches.length,
    showing: formatted.length,
    truncated: matches.length > maxShow,
    matches: formatted,
    scopeNote,
    nameMatchNote: looksEpic
      ? undefined
      : 'Name search matches only the first letter and letter count of each word against masked names — verify the exact row using the EPIC number.',
    advice: 'If this is the user\'s entry and their name was deleted by mistake, advise them to visit Prayagi Store & Services for Voter ID / Form 6 assistance (listed fee ₹50 per application) or check voters.eci.gov.in.',
  };
}
