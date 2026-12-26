/* Voter roll search - matching rules only, no DOM.
 * Runs in the browser and in node (tests). Everything happens on the device:
 * the data files come from this site once, the search itself is local. */
(function (root) {
  'use strict';

  var CONS = [['क्ष','ksh'],['ज्ञ','gn'],['त्र','tr'],['श्र','shr'],
    ['क','k'],['ख','kh'],['ग','g'],['घ','gh'],['ङ','n'],
    ['च','ch'],['छ','chh'],['ज','j'],['झ','jh'],['ञ','n'],
    ['ट','t'],['ठ','th'],['ड','d'],['ढ','dh'],['ण','n'],
    ['त','t'],['थ','th'],['द','d'],['ध','dh'],['न','n'],
    ['प','p'],['फ','ph'],['ब','b'],['भ','bh'],['म','m'],
    ['य','y'],['र','r'],['ल','l'],['व','v'],['श','sh'],['ष','sh'],['स','s'],['ह','h'],['ळ','l'],
    ['क़','q'],['ख़','kh'],['ग़','g'],['ज़','z'],['ड़','r'],['ढ़','rh'],['फ़','f']];
  var VMAP = {'अ':'a','आ':'aa','इ':'i','ई':'ee','उ':'u','ऊ':'oo','ऋ':'ri','ए':'e','ऐ':'ai','ओ':'o','औ':'au'};
  var MATRA = {'ा':'aa','ि':'i','ी':'ee','ु':'u','ू':'oo','ृ':'ri','े':'e','ै':'ai','ो':'o','ौ':'au'};
  var SIGN = {'ं':'n','ँ':'n','ः':'h','्':'','ॅ':'e','ऽ':''};

  function isDev(s) { return /[\u0900-\u097f]/.test(s); }

  // Devanagari -> Latin, deterministic (no API).
  function translit(s) {
    s = String(s == null ? '' : s);
    var out = '', i = 0, n = s.length, j, pair;
    while (i < n) {
      var ch = s.charAt(i);
      if (SIGN.hasOwnProperty(ch)) { out += SIGN[ch]; i += 1; continue; }
      if (MATRA.hasOwnProperty(ch)) { out += MATRA[ch]; i += 1; continue; }
      if (VMAP.hasOwnProperty(ch)) { out += VMAP[ch]; i += 1; continue; }
      if (ch === ' ') { out += ' '; i += 1; continue; }
      var hit = false;
      for (j = 0; j < CONS.length; j += 1) {
        pair = CONS[j];
        if (s.substr(i, pair[0].length) === pair[0]) {
          out += pair[1];
          i += pair[0].length;
          hit = true;
          var nx = s.charAt(i);
          if (!(MATRA.hasOwnProperty(nx) || nx === '्' || nx === 'ं' || nx === 'ँ' || nx === 'ः' || nx === 'ॅ')) out += 'a';
          break;
        }
      }
      if (hit) continue;
      if (s.charCodeAt(i) < 128) { out += ch; i += 1; continue; }
      i += 1;
    }
    out = out.replace(/\s+/g, ' ').trim();
    // Hindi drops the final inherent "a" of a word: राम -> ram, not rama.
    var w = out.split(' ');
    for (var k = 0; k < w.length; k += 1) {
      if (w[k].length > 1 && w[k].slice(-1) === 'a') w[k] = w[k].slice(0, -1);
    }
    return w.join(' ');
  }

  // Matching key: same shape whether the person typed Hindi or English.
  function key(s, loose) {
    var r = isDev(s) ? translit(s) : String(s == null ? '' : s);
    r = r.toLowerCase().replace(/[^a-z ]/g, '').replace(/ /g, '');
    var pairs = [['chh','ch'],['sh','s'],['ksh','ks'],['ph','f'],['z','j'],['q','k'],['x','ks'],['w','v'],
                 ['ee','i'],['ii','i'],['oo','u'],['uu','u']];
    for (var i = 0; i < pairs.length; i += 1) r = r.split(pairs[i][0]).join(pairs[i][1]);
    r = r.replace(/(.)\1+/g, '$1');
    if (loose) {
      var lp = [['kh','k'],['gh','g'],['th','t'],['dh','d'],['bh','b'],['ch','c'],['y','i'],['v','b'],['f','p'],['e','i'],['o','u']];
      for (var q = 0; q < lp.length; q += 1) r = r.split(lp[q][0]).join(lp[q][1]);
    }
    if (r.slice(-1) === 'a') r = r.slice(0, -1);
    return r;
  }

  function lev(a, b) {
    if (a === b) return 0;
    if (!a.length) return b.length;
    if (!b.length) return a.length;
    var prev = [], cur = [], i, j;
    for (j = 0; j <= b.length; j += 1) prev[j] = j;
    for (i = 1; i <= a.length; i += 1) {
      cur[0] = i;
      for (j = 1; j <= b.length; j += 1) {
        cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a.charAt(i - 1) === b.charAt(j - 1) ? 0 : 1));
      }
      prev = cur.slice();
    }
    return prev[b.length];
  }

  function trigrams(s) {
    var t = [], i;
    for (i = 0; i < s.length - 2; i += 1) t.push(s.substr(i, 3));
    return t;
  }

  function trigSim(a, b) {
    var ta = trigrams(a), tb = trigrams(b), i, hit = 0;
    if (!ta.length || !tb.length) return 0;
    for (i = 0; i < ta.length; i += 1) if (tb.indexOf(ta[i]) >= 0) hit += 1;
    return hit / Math.max(ta.length, tb.length);
  }

  // 100 = the key is the same; 90s = the typed text sits inside the name;
  // 70s = a small spelling difference; 60s = shared word shapes.
  function scoreName(qk, qkl, target, targetLoose) {
    if (!qk || !target) return 0;
    if (qk === target) return 100;
    if (qk.length < 2) return 0;
    if (target.indexOf(qk) === 0) return 94;
    // a 2-letter query must not match the middle of a name ("jk" inside "manoj kumar")
    if (target.indexOf(qk) > 0 && qk.length >= 3) return 86;
    if (qkl === targetLoose) return 80;
    var d = lev(qk, target);
    if (d <= 2) return 74 - d * 6;
    if (targetLoose.indexOf(qkl) === 0) return 68;
    var sim = trigSim(qk, target);
    if (sim >= 0.5) return 40 + Math.round(sim * 20);
    return 0;
  }

  function normEpic(s) {
    return String(s == null ? '' : s).toUpperCase().replace(/[^A-Z0-9]/g, '');
  }

  // The roll carries two EPIC shapes: AFF7491624 and UP/56/276/0405630.
  // People type them with spaces, hyphens or without the slashes.
  function epicKind(s) {
    var up = String(s == null ? '' : s).toUpperCase().replace(/[^A-Z0-9\/]/g, '');
    if (/^[A-Z]{3}[0-9]{7}$/.test(up)) return { ok: true, kind: 'std', norm: up };
    if (/^[A-Z]{2}\/[0-9]{2}\/[0-9]{3}\/[0-9]{7}$/.test(up)) return { ok: true, kind: 'series', norm: up };
    var bare = up.replace(/\//g, '');
    if (/^[A-Z]{2}[0-9]{12}$/.test(bare)) {
      return { ok: true, kind: 'series', norm: bare.slice(0, 2) + '/' + bare.slice(2, 4) + '/' + bare.slice(4, 7) + '/' + bare.slice(7) };
    }
    return { ok: false, kind: 'bad', norm: up };
  }

  function digits(s) {
    var dev = '०१२३४५६७८९';
    return String(s == null ? '' : s).replace(/[०-९]/g, function (c) { return String(dev.indexOf(c)); });
  }

  // dd/mm/yyyy, dd-mm-yyyy, yyyy-mm-dd or dd.mm.yyyy -> {d,m,y}
  function parseDob(s) {
    s = digits(s).replace(/[^0-9]/g, '');
    var d, m, y;
    if (s.length === 8) {
      var y4 = parseInt(s.slice(0, 4), 10);
      if (y4 >= 1900 && y4 <= 2027) { y = s.slice(0, 4); m = s.slice(4, 6); d = s.slice(6, 8); }
      else { d = s.slice(0, 2); m = s.slice(2, 4); y = s.slice(4, 8); }
    } else return null;
    d = parseInt(d, 10); m = parseInt(m, 10); y = parseInt(y, 10);
    if (!(d >= 1 && d <= 31 && m >= 1 && m <= 12 && y >= 1900 && y <= 2027)) return null;
    return { d: d, m: m, y: y };
  }

  // Age on the roll's qualifying date (01-01-2027), not today.
  function ageFromDob(s) {
    var p = parseDob(s);
    if (!p) return null;
    var age = 2027 - p.y;
    if (p.m > 1 || (p.m === 1 && p.d > 1)) age -= 1;
    if (age < 0 || age > 120) return null;
    return age;
  }

  function relLabel(t) {
    if (t === 'f') return 'पिता';
    if (t === 'h') return 'पति';
    if (t === 'm') return 'माता';
    return 'संबंधी';
  }

  // rows: array of {n,nr,r,rr,t,a,g,e,h,s,k,kl,rk,rkl,part}
  // One form, all fields at once: every field that is filled narrows the list (AND).
  function search(rows, q) {
    var part = q.part ? parseInt(q.part, 10) : 0;
    var name = (q.name || '').trim();
    var rel = (q.rel || '').trim();
    var epic = normEpic(q.epic || '');
    var ageRaw = (q.age == null ? '' : String(q.age)).trim();
    var age = ageRaw ? parseInt(digits(ageRaw), 10) : null;
    if (age != null && isNaN(age)) age = null;
    // date of birth wins when both are filled: it is the one value the roll can be checked against
    if (q.dob) {
      var dobAge = ageFromDob(q.dob);
      if (dobAge != null) age = dobAge;
    }
    var nk = name ? key(name) : '', nkl = name ? key(name, true) : '';
    var rk = rel ? key(rel) : '', rkl = rel ? key(rel, true) : '';
    var out = [];
    var i, row, sName, sRel, diff, hit;

    if (!nk && !rk && !epic && age == null) return { list: [], epicMiss: false };

    for (i = 0; i < rows.length; i += 1) {
      row = rows[i];
      if (part && row.part !== part) continue;
      hit = { name: false, rel: false, age: '', epic: false };
      if (epic) {
        if (normEpic(row.e) !== epic) continue;
        hit.epic = true;
      }
      if (nk) {
        sName = scoreName(nk, nkl, row.k, row.kl);
        if (sName < 55) continue;
        hit.name = true;
      } else sName = 0;
      if (rk) {
        sRel = row.rk ? scoreName(rk, rkl, row.rk, row.rkl) : 0;
        if (sRel < 55) continue;
        hit.rel = true;
      } else sRel = 0;
      if (age != null) {
        if (!row.a) continue;
        diff = Math.abs(row.a - age);
        if (diff > 2) continue;
        hit.age = diff === 0 ? 'exact' : ('pm' + diff);
      }
      out.push({ row: row, nameScore: sName, relScore: sRel, hit: hit });
    }

    var epicMiss = !!(epic && !out.length);
    out.sort(function (a, b) {
      if (a.hit.epic !== b.hit.epic) return a.hit.epic ? -1 : 1;
      var ae = a.hit.age === 'exact' ? 1 : 0, be = b.hit.age === 'exact' ? 1 : 0;
      if (ae !== be) return be - ae;
      if (b.nameScore !== a.nameScore) return b.nameScore - a.nameScore;
      if (b.relScore !== a.relScore) return b.relScore - a.relScore;
      return a.row.part - b.row.part || a.row.s - b.row.s;
    });
    return { list: out.slice(0, 20), epicMiss: epicMiss };
  }

  var api = { translit: translit, key: key, lev: lev, scoreName: scoreName, normEpic: normEpic, epicKind: epicKind,
              digits: digits, parseDob: parseDob, ageFromDob: ageFromDob, relLabel: relLabel, search: search };
  root.VoterRollCore = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
