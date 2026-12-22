'use strict';
// No page may present 22 Dec 2026 as a government deadline. The official portal
// (cmkamal.up.gov.in) announces only that registration started 15 Dec 2026, 11:30;
// it publishes no last date. 21-22 Dec are the kendra's own camp days, and the
// token portal's own cutoff is an internal switch, never a public "last date".
const fs = require('node:fs');
const assert = require('node:assert/strict');

const pages = ['index.html', 'cm-kamal-yojana/index.html'];
const scripts = ['cm-kamal-yojana/timers.js', 'cm-kamal-yojana/checker.js', 'cm-kamal-yojana/cmk-form.js'];
const all = [...pages, ...scripts].filter((f) => fs.existsSync(f));

for (const f of all) {
  const s = fs.readFileSync(f, 'utf8');
  // A bare claim that the last date is 22 Dec must not exist.
  assert(!/अंतिम तिथि[^।<]{0,40}22 दिसंबर/.test(s.replace(/घोषित नहीं है/g, '')), f + ' must not state 22 Dec as the last date');
  assert(!/22 दिसंबर 2026[^।<]{0,20}तक आवेदन/.test(s), f + ' must not say applications run until 22 Dec');
  assert(!/last date[^.<]{0,30}22/i.test(s), f + ' must not say 22 Dec is the last date');
  // Where the date does appear, it is the kendra's camp or an explicit "not declared".
  for (const m of s.matchAll(/([^।<>\n]{0,60})22 दिसंबर([^।<>\n]{0,60})/g)) {
    const ctx = (m[1] + '22 दिसंबर' + m[2]).trim();
    // Only mentions that tie 22 Dec to applications can be a deadline claim.
    const aboutApplications = /आवेदन|aavedan|application|last date|अंतिम/i.test(ctx);
    if (!aboutApplications) continue;   // a data sync or camp date is fine
    const ok = /शिविर|camp|घोषित नहीं|केंद्र पर फॉर्म|काउंटडाउन|countdown|तक केंद्र|सिंक|sync/i.test(ctx);
    assert(ok, f + ' must not tie 22 Dec to applications as a deadline: ' + ctx);
  }
}

// The public text says applications are open since 15 Dec 2026.
const home = fs.readFileSync('index.html', 'utf8');
assert(/15 दिसंबर 2026/.test(home), 'homepage says when applications opened');
assert(/आवेदन चालू हैं/.test(home), 'homepage says applications are open');

// The internal cutoff still exists (the token portal closes at 23 Dec 00:00 IST),
// but only as a switch, with the reason recorded next to it.
const timers = fs.readFileSync('cm-kamal-yojana/timers.js', 'utf8');
assert(/WINDOW_CLOSE:\s*'2026-12-22T23:59:59\+05:30'/.test(timers), 'internal cutoff kept');
assert(/सरकारी अंतिम तिथि नहीं है/.test(timers), 'cutoff is documented as not a government deadline');

// The stray duplicate timer file is gone: one page, one script.
assert(!fs.existsSync('cm-kamal-yojana/1-timers.js'), 'no duplicate timer script');
assert(fs.readFileSync('cm-kamal-yojana/index.html', 'utf8').includes('<script src="timers.js"'), 'page loads the one timer script');

console.log('no government deadline is claimed anywhere (test passed)');
