/* Pure domain logic for Prayagi Store & Services (zero DOM/Firebase dependencies).
 * Shared across /token/, /customer/, /staff/, /admin/, /app/, /tools/ and unit tests.
 */

export const OWNER_EMAILS = Object.freeze([
  'prayagideepak@gmail.com',
  'prayagijanseva@gmail.com',
]);

export const DEFAULT_SERVICES = Object.freeze([
  { id: '01', name: 'PAN कार्ड सेवा', nameEn: 'PAN Card Service', amount: '₹150' },
  { id: '02', name: 'रेल टिकट बुकिंग', nameEn: 'IRCTC Rail Ticket', amount: 'MRP + ₹20' },
  { id: '03', name: 'बीमा सेवा', nameEn: 'Insurance (POSP)', amount: 'कोई अतिरिक्त शुल्क नहीं' },
  { id: '04', name: 'आयुष्मान सहायता', nameEn: 'Ayushman Card Help', amount: 'दुकान पर पूछें' },
  { id: '05', name: 'पासपोर्ट आवेदन सहायता', nameEn: 'Passport Assistance', amount: '₹3000' },
  { id: '06', name: 'वाहन प्रदूषण / PUC', nameEn: 'Vehicle PUC', amount: 'MRP + ₹10' },
  { id: '07', name: 'ड्राइविंग लाइसेंस व RTO', nameEn: 'Driving License & RTO', amount: '₹50–₹200' },
  { id: '08', name: 'Voter ID सेवा', nameEn: 'Voter ID Service', amount: '₹50' },
  { id: '09', name: 'Print out', nameEn: 'Print & Scan', amount: '₹10/पेज (F+B ₹12)' },
  { id: '10', name: 'Consulting', nameEn: 'Consulting (30 min)', amount: '₹200 (₹50 advance)' },
  { id: '11', name: 'Police Verification (UP)', nameEn: 'Police Verification (UP)', amount: '₹100' },
  { id: '12', name: 'Caste Certificate', nameEn: 'Caste Certificate', amount: '₹100' },
  { id: '13', name: 'Income Certificate', nameEn: 'Income Certificate', amount: '₹100' },
  { id: '14', name: 'Domicile Certificate', nameEn: 'Domicile Certificate', amount: '₹100' },
  { id: '15', name: 'PM उज्ज्वला 3.0 (फॉर्म भरना)', nameEn: 'PM Ujjwala 3.0 (form help)', amount: '₹100 (फॉर्म भरने का शुल्क)' },
  { id: '16', name: 'CM कमल योजना (फॉर्म भरना)', nameEn: 'CM Kamal Yojana (form help)', amount: '₹50 (केंद्र शुल्क)' },
  { id: '17', name: 'नया वोटर आईडी रजिस्ट्रेशन (Form 6)', nameEn: 'New Voter ID Registration (Form 6)', amount: '₹100 (सेवा शुल्क)' },
]);

/* Emergency (same-day, less than 1.5 h) booking charge.
 * Owner rule 25 Dec 2026: Rs 50 up to 31 Dec 2026, Rs 100 from 1 Jan 2027,
 * non-refundable in both cases. One place only - change it here.
 * The switch follows the APPOINTMENT date in IST, not today's date.
 */
export const EMERGENCY_CHARGE = Object.freeze({
  beforeSwitchRupees: 50,
  fromSwitchRupees: 100,
  switchDateIst: '2027-01-01',
  nonRefundable: true,
});

/** Rupees payable for an emergency booking on dateKey (yyyy-mm-dd, IST). */
export function emergencyChargeRupees(dateKey) {
  const day = String(dateKey || '').slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return EMERGENCY_CHARGE.beforeSwitchRupees;
  return day >= EMERGENCY_CHARGE.switchDateIst
    ? EMERGENCY_CHARGE.fromSwitchRupees
    : EMERGENCY_CHARGE.beforeSwitchRupees;
}

export const DEFAULT_SITE_CONTENT = Object.freeze({
  version: 1,
  season: 'winter',
  hero: {
    eyebrow: 'पंजीकृत CSC जन सेवा केंद्र · 2017 से',
    heading: 'डिजिटल सेवाएँ और दस्तावेज़ी सहायता',
    highlight: 'एक ही स्थान पर',
    lead: 'Prayagi Store & Services — नैनी, प्रयागराज में स्थित आपका विश्वसनीय CSC जन सेवा केंद्र। PAN, रेल टिकट, बीमा, पासपोर्ट और प्रमाण पत्रों के कामों में सहायता, साफ़ शुल्क और दस्तावेज़ों की पूरी सूची के साथ।',
  },
  hours: {
    winter: {
      label: 'शीतकालीन समय',
      slots: [['09:30', '14:00'], ['16:30', '20:00']],
      rows: [['सोम – शनि:', '9:30 – 2:00'], ['शाम:', '4:30 – 8:00']],
    },
    summer: {
      label: 'ग्रीष्मकालीन समय',
      slots: [['09:00', '13:00'], ['17:00', '20:00']],
      rows: [['सोम – शनि:', '9:00 – 1:00'], ['शाम:', '5:00 – 8:00']],
    },
    sunday_closed: true,
  },
  announcements: [
    {
      id: 'cmkamal',
      label: 'CM कमल योजना',
      from: '2026-12-15',
      to: '',
      text: 'आवेदन चालू हैं (15 दिसंबर 2026 से)।',
      link: '/cm-kamal-yojana/',
      link_text: 'पूरी जानकारी और पात्रता देखें',
    },
  ],
  social: [
    { name: 'Instagram', handle: '@prayagidigital', url: 'https://www.instagram.com/prayagidigital/' },
    { name: 'Facebook', handle: 'Prayagi Store And Services', url: 'https://www.facebook.com/prayagidigital/' },
    { name: 'X (Twitter)', handle: '@prayagidigital', url: 'https://x.com/prayagidigital' },
    { name: 'YouTube', handle: '@prayagidigital', url: 'https://www.youtube.com/@prayagidigital' },
    { name: 'Google review', handle: 'समीक्षा लिखें', url: 'https://g.page/r/Cb-auT1nZLC5EBM/review' },
  ],
  contact: {
    phone: '+919235939809',
    phone_display: '92359 39809',
    email: 'prayagijanseva@gmail.com',
    address: 'Shop No 2, Vinod Mehra Market, Sangam Road, Near Arail Prathmik Vidyalaya, Naini, Prayagraj 211008',
    maps: 'https://www.google.com/maps/search/?api=1&query=25.416621%2C81.878152',
  },
  seo: {
    title: 'Prayagi Store & Services | PAN, CSC सेवाएँ और प्रिंट — नैनी, प्रयागराज',
    description: 'नैनी, प्रयागराज में पंजीकृत CSC जन सेवा केंद्र: PAN कार्ड, रेल टिकट, बीमा, पासपोर्ट आवेदन, प्रमाण पत्र, प्रिंट और स्कैन।',
  },
});

export function normalizeEmail(email) {
  return String(email || '').trim().toLowerCase();
}

export function isOwnerEmail(email) {
  const norm = normalizeEmail(email);
  return norm.length > 0 && OWNER_EMAILS.includes(norm);
}

export function canAccessStaff(role) {
  return role === 'owner' || role === 'staff';
}

export function cleanMobile(raw) {
  return String(raw || '').replace(/\D/g, '').slice(0, 10);
}

export function isValidMobile(raw) {
  return /^[6-9][0-9]{9}$/.test(String(raw || ''));
}

export function isValidDateKey(raw) {
  return /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(String(raw || ''));
}

export function isValidTimeKey(raw) {
  return /^([01][0-9]|2[0-3]):[0-5][0-9]$/.test(String(raw || ''));
}

export function formatIstDate(date = new Date()) {
  const d = new Date(date.getTime() + 330 * 60000);
  return d.toISOString().slice(0, 10);
}

export function formatDisplayDate(dateKey, lang = 'hi') {
  if (!isValidDateKey(dateKey)) return String(dateKey || '');
  const [y, m, d] = dateKey.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  const locale = lang === 'en' ? 'en-IN' : 'hi-IN';
  return dt.toLocaleDateString(locale, {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    timeZone: 'UTC',
  });
}

/* link/link-config.json ka manual override — owner ka ek din ka faisla.
   state: auto | open | closed; date: YYYY-MM-DD (khaali = har din).
   Sirf usi din lagta hai, agle din apne aap normal schedule. */
export function dayOverrideState(override, todayKey = formatIstDate()) {
  if (!override || typeof override !== 'object') return null;
  const state = String(override.state || '').trim().toLowerCase();
  if (state !== 'open' && state !== 'closed') return null;
  const date = String(override.date || '').trim();
  if (date && date !== todayKey) return null;
  return state;
}

/* Owner ke saare din-wise overrides (link/link-config.json ka dayOverrides).
   Ye static file se aata hai, Firestore se nahi — isliye closures ki read fail
   ho jaye to bhi band din ka pata yahin se chalta hai. */
let dayOverridesMap = {};

/* Override config ko padho. Fail ho to null — page purane schedule par chalta hai. */
export async function fetchDayOverride() {
  try {
    const res = await fetch('/link/link-config.json', { cache: 'no-store' });
    if (!res.ok) return null;
    const cfg = await res.json();
    if (!cfg || typeof cfg !== 'object') return null;
    dayOverridesMap = cfg.dayOverrides && typeof cfg.dayOverrides === 'object' ? cfg.dayOverrides : {};
    const override = cfg.override && typeof cfg.override === 'object' ? { ...cfg.override } : null;
    /* Us din ke apne slots (holiday / der se khulne wala din) override ke saath hi bhejo. */
    const today = formatIstDate();
    const day = cfg.dayOverrides && cfg.dayOverrides[today];
    if (day && Array.isArray(day.slots)) {
      return { ...(override || {}), daySlots: day.slots, dayNote: day.note || '' };
    }
    return override;
  } catch (err) {
    return null;
  }
}

/* Us din ke liye owner ne slots khaali rakhe hain (holiday) — us din token band.
   map na do to link-config.json se aaya hua map use hota hai. */
export function isDayClosedByOverride(dateKey, map = dayOverridesMap) {
  if (!dateKey || !map || typeof map !== 'object') return false;
  const day = map[dateKey];
  return Boolean(day && Array.isArray(day.slots) && day.slots.length === 0);
}

/* Token page ke day-dropdown ke liye: Firestore closures aur static dayOverrides
   dono hata kar khule din do. */
export function pickerDays(closures = [], count = 5, fromDate = new Date(), lang = 'hi', map = dayOverridesMap) {
  return nextOpenDays(closures, count + 2, fromDate, lang)
    .filter((d) => !isDayClosedByOverride(d.ds, map))
    .slice(0, count);
}

export function isShopOpenNow(content = DEFAULT_SITE_CONTENT, now = new Date(), override = null) {
  const forced = dayOverrideState(override, formatIstDate(now));
  if (forced === 'closed') return { open: false, reason: 'override' };
  if (forced === 'open') return { open: true, closesAt: '', reason: 'override' };
  const ist = new Date(now.getTime() + 330 * 60000);
  const day = ist.getUTCDay();
  const minutes = ist.getUTCHours() * 60 + ist.getUTCMinutes();
  const seasonKey = content?.season === 'summer' ? 'summer' : 'winter';
  /* Aaj ke apne slots (dayOverrides) pehle — holiday ya der se khulne wala din. */
  const daySlots = Array.isArray(override?.daySlots) ? override.daySlots : null;
  const slots = daySlots || content?.hours?.[seasonKey]?.slots || DEFAULT_SITE_CONTENT.hours.winter.slots;
  if (daySlots && daySlots.length === 0) return { open: false, reason: 'holiday', note: override.dayNote || '' };
  if (day === 0 && (content?.hours?.sunday_closed !== false)) {
    return { open: false, reason: 'sunday' };
  }
  for (const pair of slots) {
    const [oh, om] = String(pair[0] || '09:30').split(':').map(Number);
    const [ch, cm] = String(pair[1] || '14:00').split(':').map(Number);
    if (minutes >= oh * 60 + om && minutes < ch * 60 + cm) {
      return { open: true, closesAt: pair[1] };
    }
  }
  const first = slots[0] ? String(slots[0][0] || '') : '';
  return { open: false, reason: 'hours', opensAt: first, note: override?.dayNote || '' };
}

export function nextOpenDays(closures = [], count = 4, fromDate = new Date(), lang = 'hi') {
  const closedSet = new Set(
    closures.map((c) => (typeof c === 'string' ? c : c?.date)).filter(Boolean)
  );
  const out = [];
  const startKey = formatIstDate(fromDate);
  const [sy, sm, sd] = startKey.split('-').map(Number);
  let cursor = new Date(Date.UTC(sy, sm - 1, sd));

  for (let i = 0; i < 30 && out.length < count; i++) {
    const ds = cursor.toISOString().slice(0, 10);
    const dow = cursor.getUTCDay();
    if (dow !== 0 && !closedSet.has(ds)) {
      const prefix = i === 0 ? (lang === 'en' ? 'Today — ' : 'आज — ') : i === 1 ? (lang === 'en' ? 'Tomorrow — ' : 'कल — ') : '';
      out.push({ ds, label: prefix + formatDisplayDate(ds, lang), isToday: i === 0 });
    }
    cursor.setUTCDate(cursor.getUTCDate() + 1);
  }
  return out;
}

export function makeGuestTokenDocId(dateKey) {
  let rand = '';
  if (globalThis.crypto && typeof globalThis.crypto.getRandomValues === 'function') {
    const buf = new Uint8Array(6);
    globalThis.crypto.getRandomValues(buf);
    rand = Array.from(buf, (b) => b.toString(16).padStart(2, '0')).join('');
  } else {
    rand = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
  }
  return `${dateKey}_g_${rand}`.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64);
}

/* Staff token ka doc id. Ek mobile se din me 3 token tak ho sakte hain (29 Dec 2026),
   isliye pehla token purana id (`date_mobile`) hi rakhta hai aur doosra/teesra `_2`/`_3`
   suffix lete hain - purane token aur unke test waise hi chalte rahein. */
export function makeTokenDocId(dateKey, mobile, seq = 1) {
  const cleaned = cleanMobile(mobile);
  if (isValidMobile(cleaned)) {
    const n = Number.isFinite(Number(seq)) ? Math.trunc(Number(seq)) : 1;
    const suffix = n > 1 ? `_${n}` : '';
    return `${dateKey}_${cleaned}${suffix}`.replace(/[^a-zA-Z0-9_-]/g, '');
  }
  return makeGuestTokenDocId(dateKey);
}

export function validateTokenInput(input, opts = {}) {
  const allowEmptyMobile = Boolean(opts?.allowEmptyMobile);
  const name = String(input?.name || '').trim().slice(0, 60);
  const rawMobile = String(input?.mobile || '').trim();
  const mobile = rawMobile ? cleanMobile(rawMobile) : '';
  const serviceId = String(input?.serviceId || '').trim();
  const date = String(input?.date || '').trim();
  const note = String(input?.note || '').trim().slice(0, 120);

  if (!name) return { ok: false, errorKey: 'errName' };
  if ((!allowEmptyMobile && !mobile) || (mobile && !isValidMobile(mobile))) {
    return { ok: false, errorKey: 'errMobile' };
  }
  if (!serviceId) return { ok: false, errorKey: 'errService' };
  if (!isValidDateKey(date)) return { ok: false, errorKey: 'errDate' };

  const svc = DEFAULT_SERVICES.find((s) => s.id === serviceId);
  if (!svc) return { ok: false, errorKey: 'errService' };

  return {
    ok: true,
    value: {
      name,
      mobile,
      serviceId: svc.id,
      serviceName: svc.name,
      amount: svc.amount,
      date,
      note,
      consent: Boolean(input?.consent),
    },
  };
}

export function validateBookingInput(input) {
  const name = String(input?.name || '').trim().slice(0, 60);
  const mobile = cleanMobile(input?.mobile);
  const service = String(input?.service || '').trim().slice(0, 80);
  const date = String(input?.date || '').trim();
  const time = String(input?.time || '').trim();
  const note = String(input?.note || '').trim().slice(0, 200);
  const emergency = Boolean(input?.emergency);

  if (!name) return { ok: false, errorKey: 'errName' };
  if (!isValidMobile(mobile)) return { ok: false, errorKey: 'errMobile' };
  if (!service) return { ok: false, errorKey: 'errService' };
  if (!isValidDateKey(date)) return { ok: false, errorKey: 'errDate' };
  if (!isValidTimeKey(time)) return { ok: false, errorKey: 'errTime' };

  return {
    ok: true,
    value: { name, mobile, service, date, time, emergency, note },
  };
}

export function buildCalendarEventPayload(booking) {
  const [hh, mm] = String(booking.time || '10:00').split(':').map(Number);
  const startDt = `${booking.date}T${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}:00+05:30`;
  const endDate = new Date(Date.parse(startDt) + 30 * 60000);
  const endIso = new Date(endDate.getTime() + 330 * 60000).toISOString().slice(0, 19) + '+05:30';

  return {
    summary: `Prayagi CSC: ${booking.service} — ${booking.name}`,
    location: 'Shop No 2, Vinod Mehra Market, Sangam Road, Naini, Prayagraj 211008',
    description: [
      `Customer: ${booking.name}`,
      `Mobile: ${booking.mobile}`,
      `Service: ${booking.service}`,
      booking.emergency ? 'Priority: Emergency booking (Rs 50)' : '',
      booking.note ? `Note: ${booking.note}` : '',
    ].filter(Boolean).join('\n'),
    start: { dateTime: startDt, timeZone: 'Asia/Kolkata' },
    end: { dateTime: endIso, timeZone: 'Asia/Kolkata' },
  };
}

export function isSafeUrl(raw) {
  const val = String(raw || '').trim();
  if (!val) return true;
  if (val.startsWith('/')) return true;
  try {
    const u = new URL(val);
    return u.protocol === 'https:' || u.protocol === 'http:';
  } catch {
    return false;
  }
}

export function validateCmsDraft(draft) {
  if (!draft || typeof draft !== 'object') {
    return { ok: false, error: 'Invalid content object.' };
  }
  const season = draft.season === 'summer' ? 'summer' : 'winter';
  const hero = {
    eyebrow: String(draft.hero?.eyebrow || '').trim().slice(0, 120),
    heading: String(draft.hero?.heading || '').trim().slice(0, 120),
    highlight: String(draft.hero?.highlight || '').trim().slice(0, 80),
    lead: String(draft.hero?.lead || '').trim().slice(0, 400),
  };
  if (!hero.heading) {
    return { ok: false, error: 'Hero heading is required.' };
  }

  const announcements = Array.isArray(draft.announcements)
    ? draft.announcements.slice(0, 20).map((item, idx) => ({
        id: String(item?.id || `note-${idx + 1}`).replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 40) || `note-${idx + 1}`,
        label: String(item?.label || '').trim().slice(0, 80),
        text: String(item?.text || '').trim().slice(0, 300),
        from: isValidDateKey(item?.from) ? item.from : '',
        to: isValidDateKey(item?.to) ? item.to : '',
        link: isSafeUrl(item?.link) ? String(item?.link || '').trim().slice(0, 240) : '',
        link_text: String(item?.link_text || '').trim().slice(0, 80),
      }))
    : [];

  const social = Array.isArray(draft.social)
    ? draft.social.slice(0, 15).map((item) => ({
        name: String(item?.name || '').trim().slice(0, 60),
        handle: String(item?.handle || '').trim().slice(0, 80),
        url: isSafeUrl(item?.url) ? String(item?.url || '').trim().slice(0, 240) : '',
      }))
    : [];

  const contact = {
    phone: String(draft.contact?.phone || '').trim().slice(0, 20),
    phone_display: String(draft.contact?.phone_display || '').trim().slice(0, 24),
    email: String(draft.contact?.email || '').trim().slice(0, 120),
    address: String(draft.contact?.address || '').trim().slice(0, 300),
    maps: isSafeUrl(draft.contact?.maps) ? String(draft.contact?.maps || '').trim().slice(0, 240) : '',
  };

  const seo = {
    title: String(draft.seo?.title || '').trim().slice(0, 80),
    description: String(draft.seo?.description || '').trim().slice(0, 200),
  };

  const normalizeSlots = (slots, fallback) => {
    if (!Array.isArray(slots) || slots.length < 2) return fallback;
    return slots.slice(0, 2).map((s, i) => {
      if (Array.isArray(s) && isValidTimeKey(s[0]) && isValidTimeKey(s[1])) return [s[0], s[1]];
      return fallback[i];
    });
  };

  const wSlots = normalizeSlots(draft.hours?.winter?.slots, DEFAULT_SITE_CONTENT.hours.winter.slots);
  const sSlots = normalizeSlots(draft.hours?.summer?.slots, DEFAULT_SITE_CONTENT.hours.summer.slots);

  return {
    ok: true,
    value: {
      version: Number.isInteger(draft.version) ? draft.version : 1,
      season,
      hero,
      hours: {
        winter: {
          label: String(draft.hours?.winter?.label || 'शीतकालीन समय').slice(0, 60),
          slots: wSlots,
          rows: [['सोम – शनि:', `${wSlots[0][0]} – ${wSlots[0][1]}`], ['शाम:', `${wSlots[1][0]} – ${wSlots[1][1]}`]],
        },
        summer: {
          label: String(draft.hours?.summer?.label || 'ग्रीष्मकालीन समय').slice(0, 60),
          slots: sSlots,
          rows: [['सोम – शनि:', `${sSlots[0][0]} – ${sSlots[0][1]}`], ['शाम:', `${sSlots[1][0]} – ${sSlots[1][1]}`]],
        },
        sunday_closed: draft.hours?.sunday_closed !== false,
      },
      announcements,
      social,
      contact,
      seo,
    },
  };
}

export function sanitizeDriveQuery(raw) {
  return String(raw || '').replace(/['"\\]/g, '').trim().slice(0, 80);
}

export function pickLocale(raw) {
  return raw === 'hi' ? 'hi' : 'en';
}

export function liveAnnouncements(announcements = [], todayKey = formatIstDate()) {
  if (!Array.isArray(announcements)) return [];
  return announcements.filter((a) => {
    if (!a || !a.text) return false;
    if (a.from && a.from > todayKey) return false;
    if (a.to && a.to < todayKey) return false;
    return true;
  });
}

export function parseEstimatedFee(amountStr) {
  const s = String(amountStr || '');
  const m = s.match(/₹\s*(\d{1,6})/);
  return m ? Number(m[1]) : 0;
}

export function summarizeTokens(tokens = []) {
  const list = Array.isArray(tokens) ? tokens : [];
  let total = 0;
  let waiting = 0;
  let called = 0;
  let completed = 0;
  let cancelled = 0;
  let pending = 0;
  let noShow = 0;
  let paidCount = 0;
  let paidEstimate = 0;

  for (const t of list) {
    if (!t) continue;
    total++;
    if (t.status === 'waiting') waiting++;
    else if (t.status === 'called') called++;
    else if (t.status === 'completed') completed++;
    else if (t.status === 'cancelled') cancelled++;
    else if (t.status === 'pending') pending++;
    else if (t.status === 'no_show') noShow++;
    if (t.paid) {
      paidCount++;
      paidEstimate += parseEstimatedFee(t.amount);
    }
  }
  return { total, waiting, called, completed, cancelled, pending, noShow, paidCount, paidEstimate };
}

function csvCell(val) {
  const s = String(val ?? '');
  if (/^[=+\-@\t\r]/.test(s)) return `"'${s.replace(/"/g, '""')}"`;
  if (/[",\n\r]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
  return s;
}

export function tokensToCsv(tokens = []) {
  const header = ['Date', 'Token', 'Name', 'Mobile', 'Service', 'Fee', 'Status', 'Paid', 'Source', 'Note', 'Remark'];
  const rows = [header.join(',')];
  for (const t of (Array.isArray(tokens) ? tokens : [])) {
    if (!t) continue;
    rows.push([
      t.date || '',
      t.tokenNumber ?? '',
      t.name || '',
      t.mobile || '',
      t.serviceName || '',
      t.amount || '',
      t.status || '',
      t.paid ? 'Paid' : 'Unpaid',
      t.source || '',
      t.note || '',
      t.remark || '',
    ].map(csvCell).join(','));
  }
  return rows.join('\n');
}

export function buildWhatsAppSlipUrl(token, lang = 'hi') {
  const num = token?.tokenNumber ?? '—';
  const date = token?.date || '';
  const name = token?.name || '';
  const svc = token?.serviceName || '';
  const fee = token?.amount || '';
  const mobile = cleanMobile(token?.mobile);
  const lines = lang === 'en'
    ? [
        `Prayagi Store & Services — Token #${num}`,
        `Date: ${date}`,
        `Name: ${name}`,
        `Service: ${svc}${fee ? ' (' + fee + ')' : ''}`,
        'Pay at the counter only — no online payment.',
        'Naini, Prayagraj · 92359 39809',
      ]
    : [
        `प्रयागी स्टोर एंड सर्विसेज — टोकन #${num}`,
        `दिनांक: ${date}`,
        `नाम: ${name}`,
        `सेवा: ${svc}${fee ? ' (' + fee + ')' : ''}`,
        'शुल्क केवल काउंटर पर जमा करें — ऑनलाइन कुछ नहीं।',
        'नैनी, प्रयागराज · 92359 39809',
      ];
  const text = encodeURIComponent(lines.join('\n'));
  const to = mobile.length === 10 ? `91${mobile}` : '';
  return to ? `https://wa.me/${to}?text=${text}` : `https://wa.me/?text=${text}`;
}
