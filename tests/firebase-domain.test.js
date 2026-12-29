import test from 'node:test';
import assert from 'node:assert/strict';
import {
  isOwnerEmail,
  canAccessStaff,
  cleanMobile,
  isValidMobile,
  isValidDateKey,
  nextOpenDays,
  makeTokenDocId,
  validateTokenInput,
  validateBookingInput,
  buildCalendarEventPayload,
  validateCmsDraft,
  sanitizeDriveQuery,
  liveAnnouncements,
  parseEstimatedFee,
  summarizeTokens,
  tokensToCsv,
  buildWhatsAppSlipUrl,
  DEFAULT_SITE_CONTENT,
} from '../firebase/domain.js';

test('owner email & staff access RBAC helpers', () => {
  assert.equal(isOwnerEmail('prayagideepak@gmail.com'), true);
  assert.equal(isOwnerEmail('  PRAYAGIJANSEVA@GMAIL.COM '), true);
  assert.equal(isOwnerEmail('customer@example.com'), false);
  assert.equal(canAccessStaff('owner'), true);
  assert.equal(canAccessStaff('staff'), true);
  assert.equal(canAccessStaff('customer'), false);
  assert.equal(canAccessStaff('guest'), false);
});

test('mobile and date validation helpers', () => {
  assert.equal(cleanMobile('+91 98765-43210'), '9198765432');
  assert.equal(cleanMobile('98765 43210'), '9876543210');
  assert.equal(isValidMobile('9876543210'), true);
  assert.equal(isValidMobile('98765'), false);
  assert.equal(isValidDateKey('2026-12-24'), true);
  assert.equal(isValidDateKey('24-12-2026'), false);
});

test('nextOpenDays skips Sundays and closed dates', () => {
  // 2026-12-26 is Saturday, 2026-12-27 is Sunday, 2026-12-28 is Monday
  const sat = new Date('2026-12-26T06:00:00Z');
  const days = nextOpenDays([{ date: '2026-12-28' }], 3, sat, 'en');
  assert.equal(days.length, 3);
  assert.equal(days[0].ds, '2026-12-26');
  assert.equal(days[1].ds, '2026-12-29'); // skipped Sunday Dec 27 and closure Dec 28
  assert.equal(days[2].ds, '2026-12-30');
});

test('validateTokenInput enforces required fields and deterministic ID', () => {
  assert.equal(validateTokenInput({ name: '', mobile: '9876543210', serviceId: '01', date: '2026-12-24' }).ok, false);
  assert.equal(validateTokenInput({ name: 'Amit', mobile: '123', serviceId: '01', date: '2026-12-24' }).ok, false);
  const res = validateTokenInput({ name: 'Amit', mobile: '9876543210', serviceId: '01', date: '2026-12-24' });
  assert.equal(res.ok, true);
  assert.equal(res.value.serviceName, 'PAN कार्ड सेवा');
  assert.equal(makeTokenDocId('2026-12-24', '98765 43210'), '2026-12-24_9876543210');
  /* Ek mobile se din me 3 token (29 Dec 2026): pehla purana id, aage suffix. */
  assert.equal(makeTokenDocId('2026-12-24', '9876543210', 1), '2026-12-24_9876543210');
  assert.equal(makeTokenDocId('2026-12-24', '9876543210', 2), '2026-12-24_9876543210_2');
  assert.equal(makeTokenDocId('2026-12-24', '9876543210', 3), '2026-12-24_9876543210_3');
});

test('validateBookingInput & buildCalendarEventPayload create valid IST event', () => {
  const res = validateBookingInput({
    name: 'Sita Devi',
    mobile: '9876500000',
    service: 'PAN Card',
    date: '2026-12-29',
    time: '10:30',
    emergency: true,
    note: 'Urgent',
  });
  assert.equal(res.ok, true);
  const event = buildCalendarEventPayload(res.value);
  assert.match(event.summary, /PAN Card/);
  assert.equal(event.start.dateTime, '2026-12-29T10:30:00+05:30');
  assert.equal(event.end.dateTime, '2026-12-29T11:00:00+05:30');
  assert.equal(event.start.timeZone, 'Asia/Kolkata');
});

test('validateCmsDraft sanitizes unsafe links and preserves valid data', () => {
  const res = validateCmsDraft({
    ...DEFAULT_SITE_CONTENT,
    announcements: [
      { id: 'ok1', label: 'News', text: 'Live notice', from: '2026-12-01', to: '2026-12-31', link: 'javascript:alert(1)' },
    ],
  });
  assert.equal(res.ok, true);
  assert.equal(res.value.announcements[0].link, '');
  assert.equal(liveAnnouncements(res.value.announcements, '2026-12-24').length, 1);
  assert.equal(liveAnnouncements(res.value.announcements, '2027-01-02').length, 0);
});

test('sanitizeDriveQuery strips quotes and backslashes', () => {
  assert.equal(sanitizeDriveQuery("pan'card\\test\"1"), 'pancardtest1');
});

test('parseEstimatedFee, summarizeTokens, tokensToCsv, and WhatsApp slip URL', () => {
  assert.equal(parseEstimatedFee('₹150'), 150);
  assert.equal(parseEstimatedFee('MRP + ₹20'), 20);
  assert.equal(parseEstimatedFee('दुकान पर पूछें'), 0);

  const sample = [
    { date: '2026-12-24', tokenNumber: 1, name: 'Ravi', mobile: '9876543210', serviceName: 'PAN कार्ड सेवा', amount: '₹150', status: 'completed', paid: true, source: 'web', note: '=SUM(A1)' },
    { date: '2026-12-24', tokenNumber: 2, name: 'Priya', mobile: '9988776655', serviceName: 'Voter ID सेवा', amount: '₹50', status: 'waiting', paid: false, source: 'staff', note: '' },
    { date: '2026-12-24', tokenNumber: 3, name: 'Aman', mobile: '9123456789', serviceName: 'Print out', amount: '₹10', status: 'cancelled', paid: false, source: 'web', note: '' },
  ];
  const s = summarizeTokens(sample);
  assert.deepEqual(s, { total: 3, waiting: 1, called: 0, completed: 1, cancelled: 1, pending: 0, noShow: 0, paidCount: 1, paidEstimate: 150 });
  const s2 = summarizeTokens([
    { status: 'pending', remark: 'आधार कॉपी नहीं लाई', paid: false },
    { status: 'no_show', paid: false },
  ]);
  assert.equal(s2.pending, 1);
  assert.equal(s2.noShow, 1);

  const csv = tokensToCsv(sample);
  assert.match(csv, /^Date,Token,Name,Mobile,Service,Fee,Status,Paid,Source,Note,Remark/);
  const csvRemark = tokensToCsv([{ date: '2026-12-29', tokenNumber: 7, name: 'राम', status: 'pending', remark: 'दस्तावेज़ अधूरे', paid: false }]);
  assert.match(csvRemark, /दस्तावेज़ अधूरे/);
  assert.match(csv, /"'=SUM\(A1\)"/); // formula injection neutralized

  const waHi = buildWhatsAppSlipUrl(sample[0], 'hi');
  assert.match(waHi, /^https:\/\/wa\.me\/919876543210\?text=/);
  const waEn = buildWhatsAppSlipUrl(sample[0], 'en');
  assert.match(decodeURIComponent(waEn), /Token #1/);
});
