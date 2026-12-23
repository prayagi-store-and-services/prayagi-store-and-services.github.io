'use strict';
// The staff login entry must stay visible: owner reported it "missing" on 23 Dec 2026.
// It lives in three places - header nav, services-area shortcut, footer - and none may vanish.
const fs = require('node:fs');
const assert = require('node:assert/strict');

const home = fs.readFileSync('index.html', 'utf8');

assert(home.includes('class="staff-login-entry"'), 'services-area Staff Login shortcut present');
assert(/<li><a href="\/staff\/">[^<]*<\/a><\/li>/.test(home), 'header nav has a login link to /staff/');
assert(home.includes('<a href="/staff/">Staff login</a>'), 'footer staff login link present');

// No change may remove the page itself.
assert(fs.existsSync('staff/index.html'), 'staff page exists');

console.log('staff login entry: header, services shortcut and footer all present');
