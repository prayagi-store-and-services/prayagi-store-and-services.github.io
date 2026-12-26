import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const guard = require('../upload-guard.js');

function bytes(list) {
  return new Uint8Array(list);
}

function fileFrom(bytesIn, name, type) {
  const body = bytesIn instanceof Uint8Array ? bytesIn : bytes(bytesIn);
  return new File([body], name, { type });
}

const JPEG = [0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01];
const PNG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d];
const PDF = [0x25, 0x50, 0x44, 0x46, 0x2d, 0x31, 0x2e, 0x37, 0x0a, 0x25, 0xe2, 0xe3];
const ZIP = [0x50, 0x4b, 0x03, 0x04, 0x14, 0x00, 0x00, 0x00];
const OLE = [0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1];
const HTML = [0x3c, 0x68, 0x74, 0x6d, 0x6c, 0x3e, 0x3c, 0x73, 0x63, 0x72, 0x69, 0x70, 0x74, 0x3e];
const EXE = [0x4d, 0x5a, 0x90, 0x00, 0x03, 0x00, 0x00, 0x00];
const HEIC = [0x00, 0x00, 0x00, 0x18, 0x66, 0x74, 0x79, 0x70, 0x68, 0x65, 0x69, 0x63];

test('the real type comes from the bytes, not the name', () => {
  assert.equal(guard.sniff(bytes(JPEG)), 'jpeg');
  assert.equal(guard.sniff(bytes(PNG)), 'png');
  assert.equal(guard.sniff(bytes(PDF)), 'pdf');
  assert.equal(guard.sniff(bytes(ZIP)), 'zip');
  assert.equal(guard.sniff(bytes(OLE)), 'ole');
  assert.equal(guard.sniff(bytes(HEIC)), 'heic');
});

test('code and programs are refused as dangerous, never treated as a photo', () => {
  assert.equal(guard.sniff(bytes(HTML)), 'danger');
  assert.equal(guard.sniff(bytes(EXE)), 'danger');
});

test('a photo.jpg that is really HTML is refused with a Hindi message', async () => {
  const res = await guard.inspect(fileFrom(HTML, 'photo.jpg', 'image/jpeg'), { allow: ['image'] });
  assert.equal(res.ok, false);
  assert.equal(res.code, 'type');
  assert.match(res.error, /नहीं है/);
});

test('a PDF tool refuses an image and a photo tool refuses a PDF', async () => {
  const asPdf = await guard.inspect(fileFrom(JPEG, 'scan.pdf', 'application/pdf'), { allow: ['pdf'] });
  assert.equal(asPdf.ok, false);
  const asImage = await guard.inspect(fileFrom(PDF, 'photo.jpg', 'image/jpeg'), { allow: ['image'] });
  assert.equal(asImage.ok, false);
});

test('the size cap follows the group and the message gives the limit', async () => {
  const big = new Uint8Array(11 * 1024 * 1024);
  big.set(JPEG);
  const res = await guard.inspect(fileFrom(big, 'big.jpg', 'image/jpeg'), { allow: ['image'] });
  assert.equal(res.ok, false);
  assert.equal(res.code, 'size');
  assert.match(res.error, /10 MB/);
});

test('an empty file is refused', async () => {
  const res = await guard.inspect(fileFrom(new Uint8Array(0), 'empty.jpg', 'image/jpeg'), { allow: ['image'] });
  assert.equal(res.ok, false);
  assert.equal(res.code, 'empty');
});

test('the stored name is fresh and random, with the extension of the real type', async () => {
  const res = await guard.inspect(fileFrom(JPEG, 'my aadhaar card.php.jpg', 'image/jpeg'), { allow: ['image'] });
  assert.equal(res.ok, true);
  assert.equal(res.ext, 'jpg');

  const name = guard.randomName(res.kind, 'doc');
  assert.match(name, /^doc-\d{8}-\d{6}-[0-9a-f]{6}\.jpg$/);
  assert.ok(!name.includes('aadhaar'));
  assert.notEqual(guard.randomName('pdf', 'doc'), guard.randomName('pdf', 'doc'));
});

test('a PDF keeps its bytes but travels under a new name and type', async () => {
  const prepared = await guard.prepare(fileFrom(PDF, 'passport scan.pdf', 'application/pdf'),
    { allow: ['pdf'], reencode: false, prefix: 'doc' });
  assert.ok(prepared instanceof File);
  assert.match(prepared.name, /^doc-\d{8}-\d{6}-[0-9a-f]{6}\.pdf$/);
  assert.equal(prepared.type, 'application/pdf');
  assert.equal(prepared.size, PDF.length);
});

test('a tool text output is allowed only where text is asked for', async () => {
  const txt = new Uint8Array(Array.from('hindi text output\n').map((c) => c.charCodeAt(0)));
  assert.equal(guard.sniff(txt), 'text');
  assert.equal((await guard.inspect(fileFrom(txt, 'unicode-hindi.txt', 'text/plain'), { allow: ['image'] })).ok, false);
  assert.equal((await guard.inspect(fileFrom(txt, 'unicode-hindi.txt', 'text/plain'), { allow: ['image', 'pdf', 'text'] })).ok, true);
  const prepared = await guard.prepare(fileFrom(txt, 'unicode-hindi.txt', 'text/plain'),
    { allow: ['text'], reencode: false, prefix: 'out' });
  assert.match(prepared.name, /^out-\d{8}-\d{6}-[0-9a-f]{6}\.txt$/);
});

test('a Word file keeps its own extension under the new random name', async () => {
  const prepared = await guard.prepare(
    fileFrom(ZIP, 'aadhaar front.docx', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'),
    { allow: ['document'], reencode: false, prefix: 'doc' });
  assert.match(prepared.name, /\.docx$/);
  assert.ok(!prepared.name.includes('aadhaar'));
  assert.equal(guard.pickExt('zip', 'sheet.xlsx'), 'xlsx');
  assert.equal(guard.pickExt('zip', 'evil.php.zip'), 'zip');
});

test('checkFile reports the message instead of passing a bad file on', async () => {
  const seen = [];
  const ok = await guard.checkFile(fileFrom(HTML, 'photo.jpg', 'image/jpeg'),
    { allow: ['image'] }, (m) => seen.push(m));
  assert.equal(ok, false);
  assert.equal(seen.length, 1);

  const good = await guard.checkFile(fileFrom(JPEG, 'photo.jpg', 'image/jpeg'), { allow: ['image'] }, (m) => seen.push(m));
  assert.equal(good, true);
  assert.equal(seen.length, 1);
});

test('every page with an upload button loads the guard before its script', () => {
  const pages = [
    ['tools/index.html', 'tools.js'],
    ['app/index.html', 'app-firebase.js'],
    ['staff/index.html', 'staff.js'],
    ['customer/index.html', 'customer.js'],
  ];
  for (const [page, script] of pages) {
    const html = readFileSync(new URL('../' + page, import.meta.url), 'utf8');
    const guardAt = html.indexOf('upload-guard.js');
    const scriptAt = html.indexOf(script);
    assert.ok(guardAt > -1, page + ' must load upload-guard.js');
    assert.ok(scriptAt > guardAt, page + ' must load upload-guard.js before ' + script);
  }
});
