/* Resume builder model - the rules the builder must not break.
 * Run: node tests/resume-builder.test.js
 */
const test = require('node:test');
const assert = require('node:assert/strict');

const M = require('../tools/resume/resume-model.js');

test('headings follow the three language modes', () => {
  assert.equal(M.headings('hi').education, 'शैक्षणिक योग्यता');
  assert.equal(M.headings('en').education, 'Education');

  const both = M.headings('both');
  assert.ok(both.education.includes('शैक्षणिक योग्यता'));
  assert.ok(both.education.includes('Education'));
  assert.ok(both.declText.includes('घोषित'));
  assert.ok(both.declText.includes('declare'));
});

test('esc keeps customer text as text', () => {
  assert.equal(M.esc('<script>alert(1)</script>'), '&lt;script&gt;alert(1)&lt;/script&gt;');
  assert.equal(M.esc('Ram & Sons "A"'), 'Ram &amp; Sons &quot;A&quot;');
  assert.equal(M.esc(null), '');
  assert.equal(M.esc('  ओम  '), '  ओम  ');
});

test('lists split on commas and new lines, blanks dropped', () => {
  assert.deepEqual(M.listOf('MS Word, Excel\nहिंदी टाइपिंग ,, '), ['MS Word', 'Excel', 'हिंदी टाइपिंग']);
  assert.deepEqual(M.linesOf(' एक\n\n दो  \n'), ['एक', 'दो']);
  assert.deepEqual(M.listOf(''), []);
});

test('dates and periods read the Indian way', () => {
  assert.equal(M.dateShort('2000-01-01'), '01/01/2000');
  assert.equal(M.dateShort('01/01/2000'), '01/01/2000');
  assert.equal(M.dateShort(''), '');
  assert.equal(M.period('2021', '2023'), '2021 – 2023');
  assert.equal(M.period('2021', '', 'अब तक'), '2021 – अब तक');
  assert.equal(M.period('', '2023'), '2023');
  assert.equal(M.period('', ''), '');
});

test('only a real image data URL may become the photo', () => {
  assert.equal(M.photoSrc('data:image/jpeg;base64,AAAA'), 'data:image/jpeg;base64,AAAA');
  assert.equal(M.photoSrc('data:image/png;base64,AAAA'), 'data:image/png;base64,AAAA');
  assert.equal(M.photoSrc('javascript:alert(1)'), '');
  assert.equal(M.photoSrc('https://example.com/a.jpg'), '');
  assert.equal(M.photoSrc('data:image/svg+xml;base64,AAAA'), '');
  assert.equal(M.photoSrc(null), '');
});

test('a filled resume builds the blocks in print order', () => {
  const blocks = M.buildUnits({
    name: 'RAM KUMAR',
    role: 'Computer Operator',
    phone: '98765 43210',
    email: 'ram@example.com',
    city: 'नैनी, प्रयागराज',
    father: 'श्री मोहन लाल',
    dob: '2000-01-01',
    address: '12, नेहरू नगर, प्रयागराज',
    objective: 'मैं मेहनती हूँ।',
    education: [{ exam: 'हाई स्कूल', board: 'UP बोर्ड', year: '2012', marks: '78%' }],
    experience: [{ role: 'कंप्यूटर ऑपरेटर', org: 'ABC', from: '2021', to: '', details: 'डेटा एंट्री\nग्राहक सेवा' }],
    skills: 'Excel, Word',
    languages: 'हिंदी, English',
    achievements: 'NCC B सर्टिफिकेट',
    place: 'प्रयागराज',
    date: '2026-12-26'
  }, { lang: 'both' });

  const html = blocks.map((b) => b.html).join('\n');
  assert.ok(blocks[0].cls.includes('b-head'));
  assert.ok(html.includes('RAM KUMAR'));
  assert.ok(html.includes('98765 43210'));
  assert.ok(html.includes('01/01/2000'));
  assert.ok(html.includes('78%'));
  assert.ok(html.includes('डेटा एंट्री'));
  assert.ok(html.includes('Excel'));
  assert.ok(html.includes('NCC B सर्टिफिकेट'));
  assert.ok(html.includes('26/12/2026'));

  const order = ['head', 'personal', 'objective', 'education', 'experience', 'skills', 'languages', 'achievements', 'declaration'];
  let at = -1;
  for (const key of order) {
    const i = blocks.findIndex((b) => b.section === key);
    assert.ok(i > at, key + ' should come after the section before it');
    at = i;
  }
});

test('empty fields leave their sections out entirely', () => {
  const blocks = M.buildUnits({ name: 'नाम' }, { lang: 'hi' });
  const sections = blocks.map((b) => b.section);
  assert.deepEqual(sections, ['head', 'declaration']);

  const noDecl = M.buildUnits({ name: 'नाम', declaration: false }, { lang: 'hi' });
  assert.deepEqual(noDecl.map((b) => b.section), ['head']);
});

test('customer text can never inject markup', () => {
  const blocks = M.buildUnits({
    name: '<img src=x onerror=alert(1)>',
    objective: '<b>मोटा</b>',
    education: [{ exam: '<script>x</script>', board: 'बोर्ड' }]
  }, { lang: 'hi' });
  const html = blocks.map((b) => b.html).join('\n');
  assert.equal(html.includes('<img src=x'), false);
  assert.equal(html.includes('<script>'), false);
  assert.equal(html.includes('<b>मोटा</b>'), false);
  assert.ok(html.includes('&lt;img src=x onerror=alert(1)&gt;'));
});

test('only a checked photo appears, and only as a data URL', () => {
  const none = M.buildUnits({ name: 'A' }, { lang: 'hi' });
  assert.equal(none[0].html.includes('<img class="cv-photo"'), false);

  const ok = M.buildUnits({ name: 'A', photo: 'data:image/jpeg;base64,AAAA' }, { lang: 'hi' });
  assert.ok(ok[0].html.includes('<img class="cv-photo" alt="" src="data:image/jpeg;base64,AAAA">'));

  const bad = M.buildUnits({ name: 'A', photo: 'https://evil.example/x.jpg' }, { lang: 'hi' });
  assert.equal(bad[0].html.includes('evil.example'), false);
});

test('packing never splits a block and respects the sheet height', () => {
  const blocks = [{ id: 1 }, { id: 2 }, { id: 3 }, { id: 4 }, { id: 5 }];
  const heights = { 1: 300, 2: 300, 3: 300, 4: 100, 5: 100 };
  const pages = M.packPages(blocks, 700, (b) => heights[b.id]);
  assert.deepEqual(pages.map((p) => p.map((b) => b.id)), [[1, 2], [3, 4, 5]]);

  const flat = blocks.map((b) => b.id);
  assert.deepEqual(pages.flat().map((b) => b.id), flat, 'order is kept');

  /* a block taller than a sheet still gets its own sheet instead of looping */
  const tall = M.packPages([{ id: 1 }, { id: 2 }], 500, (b) => (b.id === 2 ? 900 : 100));
  assert.deepEqual(tall.map((p) => p.map((b) => b.id)), [[1], [2]]);
});

test('a section that runs to the next sheet asks for the continuation line', () => {
  const blocks = M.buildUnits({
    name: 'A',
    achievements: 'एक\nदो\nतीन'
  }, { lang: 'hi' });
  const marked = blocks.filter((b) => b.cont);
  assert.equal(marked.length, 2, 'every row after the first is marked');
  assert.ok(marked.every((b) => b.title === M.headings('hi').achievements));

  /* page-start height includes the continuation line */
  let asked = 0;
  M.packPages(blocks, 40, (b, atStart) => { if (atStart && b.cont) asked += 1; return 30; });
  assert.ok(asked >= 1);
});
