/**
 * Owner-managed website content (services, notices, hours, social links, gallery, hero text).
 * Storage: one private sheet tab "Content" in the same spreadsheet as the staff data.
 * Public read: GET ?action=content returns ONLY rows with status "published". No write is possible without an admin session.
 * Writes: contentList / contentSave / contentSetStatus / contentDelete, all admin-only (admin_ in Code.gs), validated here, audited.
 * No secrets live in this file.
 */
var CONTENT_KINDS = { hero: 1, service: 1, notice: 1, hours: 1, social: 1, gallery: 1, info: 1 };
var SOCIAL_HOSTS = {
  facebook: /^(www\.)?facebook\.com$/, instagram: /^(www\.)?instagram\.com$/, youtube: /^(www\.)?youtube\.com$/,
  x: /^(www\.)?(x|twitter)\.com$/, telegram: /^t\.me$/, threads: /^(www\.)?threads\.(net|com)$/
};
var CONTENT_CACHE_KEY = 'content:v1', CONTENT_CACHE_S = 300, CONTENT_MAX_ROWS = 300;

function cleanText_(v, n) { return String(v == null ? '' : v).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, ' ').trim().slice(0, n); }
function httpsUrl_(v) {
  var u = String(v || '').trim();
  var m = /^https:\/\/([^\/?#:@\s]+)(\/[^\s]*)?$/i.exec(u);
  return m && u.length <= 500 ? { url: u, host: m[1].toLowerCase() } : null;
}
function validateContent_(kind, d) {
  d = d || {};
  var o = {}, u;
  if (!CONTENT_KINDS[kind]) return { error: 'Unknown content type.' };
  if (kind === 'service') {
    o.title = cleanText_(d.title, 80); o.text = cleanText_(d.text, 300);
    if (!o.title) return { error: 'Service name is required.' };
    if (!o.text) return { error: 'Short description is required.' };
    o.order = Math.max(0, Math.min(999, parseInt(d.order, 10) || 0));
  } else if (kind === 'notice') {
    o.title = cleanText_(d.title, 100); o.text = cleanText_(d.text, 600);
    if (!o.title) return { error: 'Notice title is required.' };
    o.date = cleanText_(d.date, 10);
    if (o.date && !/^\d{4}-\d{2}-\d{2}$/.test(o.date)) return { error: 'Date must be YYYY-MM-DD.' };
    o.until = cleanText_(d.until, 10);
    if (o.until && !/^\d{4}-\d{2}-\d{2}$/.test(o.until)) return { error: 'Until date must be YYYY-MM-DD.' };
  } else if (kind === 'hero') {
    o.headline = cleanText_(d.headline, 120); o.text = cleanText_(d.text, 300);
    if (!o.headline) return { error: 'Headline is required.' };
    o.ctaText = cleanText_(d.ctaText, 40); o.ctaLink = cleanText_(d.ctaLink, 200);
    if (o.ctaLink && !/^#[a-z0-9_-]{1,40}$/i.test(o.ctaLink) && !httpsUrl_(o.ctaLink)) return { error: 'Button link must be #section or https://.' };
    o.image = cleanText_(d.image, 200);
    if (o.image && !/^assets\/[A-Za-z0-9._-]+\.(jpg|jpeg|png|webp)$/i.test(o.image) && !httpsUrl_(o.image)) return { error: 'Image must be an assets/ file or https:// URL.' };
    o.imageAlt = cleanText_(d.imageAlt, 160);
    if (o.image && !o.imageAlt) return { error: 'Image description (alt text) is required.' };
  } else if (kind === 'hours') {
    o.label = cleanText_(d.label, 60); o.text = cleanText_(d.text, 200);
    if (!o.label || !o.text) return { error: 'Hours need a label and the times.' };
    o.order = Math.max(0, Math.min(999, parseInt(d.order, 10) || 0));
  } else if (kind === 'social') {
    o.platform = cleanText_(d.platform, 20).toLowerCase();
    if (!SOCIAL_HOSTS[o.platform]) return { error: 'Platform must be one of: facebook, instagram, youtube, x, telegram, threads.' };
    u = httpsUrl_(d.url);
    if (!u || !SOCIAL_HOSTS[o.platform].test(u.host)) return { error: 'Link must be an https:// address on the matching platform.' };
    o.url = u.url; o.label = cleanText_(d.label, 40) || o.platform;
  } else if (kind === 'gallery') {
    o.image = cleanText_(d.image, 300);
    if (!/^assets\/gallery\/[A-Za-z0-9._-]+\.(jpg|jpeg|png|webp)$/i.test(o.image) && !httpsUrl_(o.image)) return { error: 'Image must be an assets/gallery file or https:// URL.' };
    o.alt = cleanText_(d.alt, 160); o.caption = cleanText_(d.caption, 160);
    if (!o.alt) return { error: 'Image description (alt text) is required.' };
  } else if (kind === 'info') {
    o.address = cleanText_(d.address, 200); o.landline = cleanText_(d.landline, 20); o.email = cleanText_(d.email, 80);
    if (o.landline && !/^[0-9 +\-]{6,20}$/.test(o.landline)) return { error: 'Phone number has invalid characters.' };
    if (o.email && !validEmail_(o.email.toLowerCase())) return { error: 'Email address looks wrong.' };
    o.mapUrl = cleanText_(d.mapUrl, 300);
    if (o.mapUrl && !httpsUrl_(o.mapUrl)) return { error: 'Map link must be https://.' };
  }
  return { data: o };
}
function contentSheet_() {
  var sh = sheet_('Content');
  return sh;
}
function contentRows_() {
  var v = contentSheet_().getDataRange().getValues().slice(1), out = [];
  for (var i = 0; i < v.length; i++) {
    var data = {}; try { data = JSON.parse(v[i][2] || '{}'); } catch (x) { data = {}; }
    out.push({ id: String(v[i][0]), kind: String(v[i][1]), data: data, status: String(v[i][3]), updated: v[i][4] instanceof Date ? v[i][4].toISOString() : String(v[i][4]), by: String(v[i][5]) });
  }
  return out;
}
function contentPublic_() {
  var cache = CacheService.getScriptCache(), hit = cache.get(CONTENT_CACHE_KEY);
  if (hit) return JSON.parse(hit);
  var res = { ok: true, updated: Date.now(), hero: null, info: null, services: [], notices: [], hours: [], social: [], gallery: [] };
  var today = Utilities.formatDate(new Date(), 'Asia/Kolkata', 'yyyy-MM-dd');
  contentRows_().forEach(function (r) {
    if (r.status !== 'published') return;
    var item = r.data; item.id = r.id;
    if (r.kind === 'hero') res.hero = item;
    else if (r.kind === 'info') res.info = item;
    else if (r.kind === 'notice') { if (!item.until || item.until >= today) res.notices.push(item); }
    else if (res[r.kind + 's'] || r.kind === 'hours') (r.kind === 'hours' ? res.hours : res[r.kind + 's']).push(item);
  });
  res.services.sort(function (a, b) { return (a.order || 0) - (b.order || 0); });
  res.hours.sort(function (a, b) { return (a.order || 0) - (b.order || 0); });
  res.notices.sort(function (a, b) { return String(b.date || '').localeCompare(String(a.date || '')); });
  cache.put(CONTENT_CACHE_KEY, JSON.stringify(res), CONTENT_CACHE_S);
  return res;
}
function contentBust_() { CacheService.getScriptCache().remove(CONTENT_CACHE_KEY); }
function contentList_() { return { ok: true, items: contentRows_() }; }
function contentSave_(b, s) {
  var kind = cleanText_(b.kind, 20), v = validateContent_(kind, b.data);
  if (v.error) return { ok: false, error: v.error };
  var sh = contentSheet_(), vals = sh.getDataRange().getValues(), id = cleanText_(b.id, 40), row = -1, status = 'draft';
  if (id) {
    for (var i = 1; i < vals.length; i++) if (String(vals[i][0]) === id) { row = i + 1; status = String(vals[i][3]); if (String(vals[i][1]) !== kind) return { ok: false, error: 'Type cannot change.' }; }
    if (row < 0) return { ok: false, error: 'Item not found.' };
  } else {
    if (vals.length > CONTENT_MAX_ROWS) return { ok: false, error: 'Too many items.' };
    var taken = {}; for (var j = 1; j < vals.length; j++) taken[String(vals[j][0])] = 1;
    do { id = 'c' + Date.now().toString(36) + rand_(4).toLowerCase().replace(/[^a-z0-9]/g, ''); } while (taken[id]);
  }
  var line = [id, kind, JSON.stringify(v.data), status, new Date(), s.email];
  if (row > 0) sh.getRange(row, 1, 1, 6).setValues([line]); else sh.appendRow(line);
  audit_(s.email, 'contentSave', kind + ':' + id); contentBust_();
  return { ok: true, id: id, status: status };
}
function contentSetStatus_(b, s) {
  var st = String(b.status || ''); if (st !== 'draft' && st !== 'published') return { ok: false, error: 'Status must be draft or published.' };
  var sh = contentSheet_(), vals = sh.getDataRange().getValues(), id = cleanText_(b.id, 40);
  for (var i = 1; i < vals.length; i++) if (String(vals[i][0]) === id) {
    if (st === 'published') {   // re-validate on publish so nothing invalid ever goes live
      var d = {}; try { d = JSON.parse(vals[i][2]); } catch (x) {}
      var v = validateContent_(String(vals[i][1]), d); if (v.error) return { ok: false, error: v.error };
    }
    sh.getRange(i + 1, 4).setValue(st); sh.getRange(i + 1, 5).setValue(new Date()); sh.getRange(i + 1, 6).setValue(s.email);
    audit_(s.email, 'content' + (st === 'published' ? 'Publish' : 'Unpublish'), id); contentBust_(); return { ok: true };
  }
  return { ok: false, error: 'Item not found.' };
}
function contentDelete_(b, s) {
  var sh = contentSheet_(), vals = sh.getDataRange().getValues(), id = cleanText_(b.id, 40);
  for (var i = 1; i < vals.length; i++) if (String(vals[i][0]) === id) { sh.deleteRow(i + 1); audit_(s.email, 'contentDelete', id); contentBust_(); return { ok: true }; }
  return { ok: false, error: 'Item not found.' };
}
