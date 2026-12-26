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

test('only the year is printed, never the month', () => {
  assert.equal(M.passOut({ month: '3', year: '2021' }), '2021');
  assert.equal(M.passOut({ month: '', year: '2021' }), '2021', 'same line whether the month was picked or not');
  assert.equal(M.passOut({ month: '3', year: '' }), '');
  assert.equal(M.passOut({}), '');
});

test('percentage works itself out from maximum and obtained marks', () => {
  assert.equal(M.percentOf({ maxMarks: '500', obtainedMarks: '392' }), 78.4);
  assert.equal(M.percentOf({ maxMarks: '600', obtainedMarks: '600' }), 100);
  assert.equal(M.percentOf({ maxMarks: '0', obtainedMarks: '10' }), null);
  assert.equal(M.percentOf({ maxMarks: '500', obtainedMarks: '' }), null);
  assert.equal(M.percentOf({ maxMarks: '500', obtainedMarks: '600' }), null, 'more than maximum is refused');
  assert.equal(M.percentOf({ maxMarks: 'abc', obtainedMarks: '10' }), null);
});

test('a CGPA row prints as CGPA, a marks row prints as a percentage', () => {
  assert.equal(M.resultOf({ rtype: 'cgpa', cgpa: '8.2', cgpaOut: '10' }), 'CGPA 8.2/10');
  assert.equal(M.resultOf({ rtype: 'cgpa', cgpa: '' }), '');
  assert.equal(M.resultOf({ rtype: 'marks', maxMarks: '500', obtainedMarks: '392' }), '78.4%');
  assert.equal(M.resultOf({ rtype: 'marks', marks: '78%' }), '78%', 'an older free-text result still prints');
});

test('education rows carry month, year and the worked-out result', () => {
  const blocks = M.buildUnits({
    name: 'A',
    education: [
      { exam: 'B.A.', board: 'University of Allahabad', month: '6', year: '2021', maxMarks: '1800', obtainedMarks: '1152' },
      { exam: 'Intermediate', board: 'UP Board', month: '4', year: '2018', rtype: 'cgpa', cgpa: '8.2', cgpaOut: '10' }
    ]
  }, { lang: 'en' });
  const html = blocks.map((b) => b.html).join('\n');
  assert.ok(html.includes('2021'));
  assert.equal(html.includes('June'), false, 'the month never reaches the page');
  assert.equal(html.includes('April'), false);
  assert.ok(html.includes('64%'), '1152 of 1800 is 64%');
  assert.ok(html.includes('CGPA 8.2/10'));
});

test('skills arrive as separate rows and print as separate chips', () => {
  const blocks = M.buildUnits({
    name: 'A',
    skills: ['Excel', 'Hindi typing', 'Data entry', 'MS Word', 'Customer service', 'Printer and scanner']
  }, { lang: 'en' });
  const html = blocks.map((b) => b.html).join('\n');
  const chipBlock = /<div class="cv-chips">(.*?)<\/div>/.exec(html);
  assert.ok(chipBlock, 'a chips block is drawn');
  assert.equal((chipBlock[1].match(/<span>/g) || []).length, 6);
  assert.ok(chipBlock[1].includes('Hindi typing'));
  assert.ok(chipBlock[1].includes('Printer and scanner'));
});

test('a picked month and an empty month print the same line, with no gap', () => {
  const withMonth = M.buildUnits({
    name: 'A',
    education: [{ exam: 'High School', board: 'UP Board', month: '5', year: '2016', maxMarks: '600', obtainedMarks: '468' }]
  }, { lang: 'en' }).map((b) => b.html).join('');
  const withoutMonth = M.buildUnits({
    name: 'A',
    education: [{ exam: 'High School', board: 'UP Board', month: '', year: '2016', maxMarks: '600', obtainedMarks: '468' }]
  }, { lang: 'en' }).map((b) => b.html).join('');
  assert.equal(withMonth, withoutMonth, 'the month changes nothing on the page');
  assert.ok(withMonth.includes('UP Board · 2016 · 78%'));
  assert.equal(/\s·\s·|·\s*\)|\(\s*\)/.test(withMonth), false, 'no empty separator or bracket');
});

test('a missing optional part leaves no gap', () => {
  const html = M.buildUnits({
    name: 'A',
    education: [{ exam: 'High School', board: '', month: '', year: '2016' }]
  }, { lang: 'en' }).map((b) => b.html).join('');
  assert.ok(html.includes('<b>High School</b>'));
  assert.ok(html.includes('<span class="cv-entry-meta">2016</span>'), 'only the year, nothing before it');
  assert.equal(html.includes(' · 2016'), false);
});
