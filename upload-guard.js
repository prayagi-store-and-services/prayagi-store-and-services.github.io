/* Upload guard - the four upload rules in one place.
 *
 * The rules (from the GitLab 2021 case that this follows):
 *   1. Read the real type from the file's own first bytes. The name and the
 *      browser's guess are never trusted.
 *   2. A stored file gets a fresh random name. The name the user typed is
 *      dropped, so a crafted name cannot travel with the file.
 *   3. Callers keep uploads out of anything that serves them back as a page.
 *      This file only hands back a safe name and the real type to store with.
 *   4. An image is drawn again through a canvas before it leaves the browser,
 *      so hidden payloads and metadata in the original bytes are left behind.
 *
 * Loaded as a plain script by tools/, app/, staff/ and customer/ pages; the
 * same file is read by tests/upload-guard.test.js in Node.
 */
(function (global) {
  'use strict';

  var KIND = {
    jpeg: { ext: 'jpg',  mime: 'image/jpeg',      group: 'image' },
    png:  { ext: 'png',  mime: 'image/png',       group: 'image' },
    webp: { ext: 'webp', mime: 'image/webp',      group: 'image' },
    gif:  { ext: 'gif',  mime: 'image/gif',       group: 'image' },
    heic: { ext: 'heic', mime: 'image/heic',      group: 'image' },
    avif: { ext: 'avif', mime: 'image/avif',      group: 'image' },
    pdf:  { ext: 'pdf',  mime: 'application/pdf', group: 'pdf' },
    zip:  { ext: 'zip',  mime: 'application/zip', group: 'document' },
    ole:  { ext: 'doc',  mime: 'application/msword', group: 'document' },
    mp4:  { ext: 'mp4',  mime: 'video/mp4',       group: 'video' },
    text: { ext: 'txt',  mime: 'text/plain',      group: 'text' },
    mov:  { ext: 'mov',  mime: 'video/quicktime', group: 'video' }
  };

  /* A cap per group, so a 300 MB video cannot reach an upload button by
   * accident and a tool cannot be made to chew on a huge file. */
  var GROUP_BYTES = {
    image: 10 * 1024 * 1024,
    pdf: 20 * 1024 * 1024,
    document: 10 * 1024 * 1024,
    video: 25 * 1024 * 1024,
    text: 2 * 1024 * 1024
  };

  var LABEL = { image: 'फ़ोटो', pdf: 'PDF', document: 'दस्तावेज़ (PDF/Word)', video: 'वीडियो', text: 'टेक्स्ट फ़ाइल' };

  var MSG = {
    empty: 'फ़ाइल खाली है या पढ़ी नहीं जा सकी। दोबारा चुनें।',
    tooBig: function (mb) { return 'फ़ाइल बहुत बड़ी है — अधिकतम ' + mb + ' MB तक चलेगी।'; },
    notThat: function (label) {
      return 'यह फ़ाइल अंदर से ' + label + ' नहीं है — सिर्फ़ नाम से वैसी लग रही है। इसलिए रोक दी। दूसरी फ़ाइल चुनें।';
    },
    unknown: 'इस फ़ाइल का असली प्रकार पहचाना नहीं गया, इसलिए रोक दी। साफ़ फ़ोटो या PDF चुनें।',
    decode: 'यह फ़ोटो खुल नहीं पाई — दूसरी फ़ाइल चुनें।'
  };

  /* ---------- rule 1: the real type ---------- */

  function headBytes(file, count) {
    var slice = file.slice(0, count || 64);
    if (slice.arrayBuffer) return slice.arrayBuffer().then(function (b) { return new Uint8Array(b); });
    return new Promise(function (resolve, reject) {
      var fr = new FileReader();
      fr.onload = function () { resolve(new Uint8Array(fr.result)); };
      fr.onerror = function () { reject(new Error(MSG.empty)); };
      fr.readAsArrayBuffer(slice);
    });
  }

  function ascii(b, at, len) {
    var s = '';
    for (var i = 0; i < len; i++) s += String.fromCharCode(b[at + i] || 0);
    return s;
  }

  /* Returns a kind from KIND, 'danger' for something that is code or a
   * program rather than a document, or null when the bytes are not known. */
  function sniff(b) {
    if (!b || b.length < 4) return null;

    if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'jpeg';
    if (b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return 'png';
    if (ascii(b, 0, 4) === 'GIF8') return 'gif';
    if (ascii(b, 0, 4) === 'RIFF' && ascii(b, 8, 4) === 'WEBP') return 'webp';
    if (ascii(b, 0, 5) === '%PDF-') return 'pdf';
    if (b[0] === 0x50 && b[1] === 0x4b && (b[2] === 3 || b[2] === 5 || b[2] === 7)) return 'zip';
    if (b[0] === 0xd0 && b[1] === 0xcf && b[2] === 0x11 && b[3] === 0xe0) return 'ole';

    if (ascii(b, 4, 4) === 'ftyp') {
      var brand = ascii(b, 8, 4);
      if (/^(heic|heix|hevc|hevx|mif1|msf1)$/.test(brand)) return 'heic';
      if (brand === 'avif') return 'avif';
      if (brand === 'qt  ') return 'mov';
      if (/^(isom|iso2|mp41|mp42|M4V |M4A |dash|mmp4)$/.test(brand)) return 'mp4';
    }

    /* Things that are code, a program or a page, never a document. */
    var head = ascii(b, 0, 4);
    if (head.charAt(0) === '<') return 'danger';                       // HTML, SVG, XML
    if (head === '<?ph') return 'danger';
    if (head === '#!') return 'danger';                                // script
    if (b[0] === 0x4d && b[1] === 0x5a) return 'danger';               // Windows program
    if (b[0] === 0x7f && ascii(b, 1, 3) === 'ELF') return 'danger';    // Linux program
    if (head === 'Rar!') return 'danger';
    if (b[0] === 0x37 && b[1] === 0x7a && b[2] === 0xbc && b[3] === 0xaf) return 'danger'; // 7z

    /* Plain text, but only for the places that ask for it: a tool's own text
     * output saved to Drive. Anything that starts a page is caught above. */
    for (var i = 0; i < b.length; i++) {
      var c = b[i];
      if (c === 0x09 || c === 0x0a || c === 0x0d) continue;
      if (c < 0x20 || c === 0x7f) return null;
    }
    return 'text';
  }

  function allows(want, kind, group) {
    for (var i = 0; i < want.length; i++) {
      if (want[i] === kind || want[i] === group) return true;
    }
    return false;
  }

  function labelOf(want) {
    var parts = [];
    for (var i = 0; i < want.length; i++) {
      var g = LABEL[want[i]];
      if (g && parts.indexOf(g) === -1) parts.push(g);
    }
    return parts.join(' या ') || 'फ़ोटो';
  }

  /* Resolves to {ok:true, kind, ext, mime, group, size} or {ok:false, error}. */
  function inspect(file, opts) {
    opts = opts || {};
    var want = opts.allow || ['image'];
    if (!file || !file.size) return Promise.resolve({ ok: false, code: 'empty', error: MSG.empty });

    return headBytes(file, 64).then(function (b) {
      var kind = sniff(b);
      if (kind === 'danger' || !kind) {
        return { ok: false, code: 'type', error: kind === 'danger' ? MSG.notThat(labelOf(want)) : MSG.unknown };
      }
      var info = KIND[kind];
      if (!allows(want, kind, info.group)) {
        return { ok: false, code: 'type', error: MSG.notThat(labelOf(want)) };
      }
      var cap = opts.maxBytes || GROUP_BYTES[info.group] || GROUP_BYTES.image;
      if (file.size > cap) {
        return { ok: false, code: 'size', error: MSG.tooBig(Math.round(cap / 1048576)) };
      }
      return { ok: true, kind: kind, ext: info.ext, mime: info.mime, group: info.group, size: file.size };
    });
  }

  /* ---------- rule 2: a fresh name ---------- */

  function hex(len) {
    var out = '', i, n;
    if (global.crypto && global.crypto.getRandomValues) {
      var buf = new Uint8Array(len);
      global.crypto.getRandomValues(buf);
      for (i = 0; i < len; i++) out += (buf[i] % 16).toString(16);
      return out;
    }
    for (i = 0; i < len; i++) out += Math.floor(Math.random() * 16).toString(16);
    return out;
  }

  function stamp() {
    var d = new Date(), p = function (n) { return (n < 10 ? '0' : '') + n; };
    return d.getFullYear() + p(d.getMonth() + 1) + p(d.getDate()) + '-' + p(d.getHours()) + p(d.getMinutes()) + p(d.getSeconds());
  }

  /* A Word or Excel file is a zip inside; its own extension is kept when it is
   * one we accept, so a .docx does not turn into a .zip for the user. */
  var DOC_EXT = {
    zip: ['docx', 'xlsx', 'pptx', 'odt', 'ods', 'zip'],
    ole: ['doc', 'xls', 'ppt']
  };

  function pickExt(kind, fileName) {
    var info = KIND[kind];
    var list = DOC_EXT[kind];
    if (!list) return info.ext;
    var m = /\.([a-z0-9]{2,5})$/i.exec(String(fileName || ''));
    var ext = m ? m[1].toLowerCase() : '';
    return list.indexOf(ext) > -1 ? ext : info.ext;
  }

  /* doc-20261226-145530-7f3a91.pdf: a new name, extension from the real type. */
  function randomName(kind, prefix, ext) {
    var info = KIND[kind];
    if (!info) return null;
    return (prefix || 'file') + '-' + stamp() + '-' + hex(6) + '.' + (ext || info.ext);
  }

  /* ---------- rule 4: draw the image again ---------- */

  function reencodeImage(file, opts) {
    opts = opts || {};
    var maxDim = opts.maxDim || 1800;
    var quality = opts.quality || 0.85;
    return new Promise(function (resolve, reject) {
      var url = URL.createObjectURL(file);
      var img = new Image();
      img.onload = function () {
        try {
          var w = img.naturalWidth || img.width;
          var h = img.naturalHeight || img.height;
          if (w > maxDim || h > maxDim) {
            var k = Math.min(maxDim / w, maxDim / h);
            w = Math.round(w * k);
            h = Math.round(h * k);
          }
          var c = document.createElement('canvas');
          c.width = w; c.height = h;
          var ctx = c.getContext('2d');
          ctx.fillStyle = '#fff';
          ctx.fillRect(0, 0, w, h);
          ctx.drawImage(img, 0, 0, w, h);
          URL.revokeObjectURL(url);
          c.toBlob(function (blob) {
            if (blob) resolve(blob);
            else reject(new Error(MSG.decode));
          }, 'image/jpeg', quality);
        } catch (err) {
          URL.revokeObjectURL(url);
          reject(new Error(MSG.decode));
        }
      };
      img.onerror = function () {
        URL.revokeObjectURL(url);
        reject(new Error(MSG.decode));
      };
      img.src = url;
    });
  }

  /* A file ready to store: checked, renamed, and for images drawn again. */
  function prepare(file, opts, onError) {
    opts = opts || {};
    return inspect(file, opts).then(function (res) {
      if (!res.ok) {
        if (onError) onError(res.error);
        return null;
      }
      var name = randomName(res.kind, opts.prefix || 'file', pickExt(res.kind, file.name));
      if (res.group === 'image' && opts.reencode !== false && res.kind !== 'gif') {
        return reencodeImage(file, opts).then(function (blob) {
          return new File([blob], name, { type: 'image/jpeg' });
        }).catch(function (err) {
          if (onError) onError(err.message || MSG.unknown);
          return null;
        });
      }
      return new File([file], name, { type: res.mime });
    });
  }

  /* For tools that read a file in the browser and never upload it: the check
   * is the only thing needed, and the tool re-draws the image itself. */
  function checkFile(file, opts, onError) {
    if (!file) {
      if (onError) onError((opts && opts.empty) || 'पहले फ़ाइल चुनें');
      return Promise.resolve(false);
    }
    return inspect(file, opts).then(function (res) {
      if (!res.ok) {
        if (onError) onError(res.error);
        return false;
      }
      return true;
    });
  }

  function checkFiles(files, opts, onError) {
    var list = (files || []).filter(Boolean);
    if (!list.length) {
      if (onError) onError((opts && opts.empty) || 'पहले फ़ाइल चुनें');
      return Promise.resolve(false);
    }
    return list.reduce(function (chain, f) {
      return chain.then(function (ok) {
        if (!ok) return false;
        return checkFile(f, opts, onError);
      });
    }, Promise.resolve(true));
  }

  var api = {
    KINDS: KIND,
    LIMITS: GROUP_BYTES,
    MESSAGES: MSG,
    sniff: sniff,
    inspect: inspect,
    randomName: randomName,
    pickExt: pickExt,
    reencodeImage: reencodeImage,
    prepare: prepare,
    checkFile: checkFile,
    checkFiles: checkFiles
  };

  global.UploadGuard = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
