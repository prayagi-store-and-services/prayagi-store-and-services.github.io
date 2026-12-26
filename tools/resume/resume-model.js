/* Resume builder - the model.
 *
 * Pure functions only: headings for the three language modes, escaping,
 * list parsing, and the block list the page turns into A4 sheets. Nothing
 * here touches the DOM, so tests/resume-builder.test.js can run it in Node
 * and the page loads the same file as a plain script.
 *
 * A "block" is the smallest piece of the resume that may not be cut in half:
 * one bullet, one education entry, one heading with its first row. The page
 * measures blocks and packs them into sheets; it never splits a block.
 */
(function (global) {
  'use strict';

  var LANGS = ['hi', 'en', 'both'];

  var H = {
    hi: {
      personal: 'व्यक्तिगत जानकारी',
      objective: 'करियर उद्देश्य',
      education: 'शैक्षणिक योग्यता',
      experience: 'कार्य अनुभव',
      skills: 'कौशल',
      languages: 'भाषाएँ',
      achievements: 'उपलब्धियाँ',
      declaration: 'घोषणा',
      father: 'पिता का नाम',
      dob: 'जन्म तिथि',
      address: 'पता',
      place: 'स्थान',
      date: 'दिनांक',
      signature: 'हस्ताक्षर',
      present: 'अब तक',
      page: 'पेज',
      continued: 'जारी',
      declText: 'मैं घोषित करता/करती हूँ कि ऊपर दी गई सारी जानकारी मेरी जानकारी के अनुसार सही है।'
    },
    en: {
      personal: 'Personal Details',
      objective: 'Career Objective',
      education: 'Education',
      experience: 'Work Experience',
      skills: 'Skills',
      languages: 'Languages',
      achievements: 'Achievements',
      declaration: 'Declaration',
      father: "Father's Name",
      dob: 'Date of Birth',
      address: 'Address',
      place: 'Place',
      date: 'Date',
      signature: 'Signature',
      present: 'Present',
      page: 'Page',
      continued: 'continued',
      declText: 'I hereby declare that the information given above is true to the best of my knowledge.'
    }
  };

  /* Section labels for the chosen language. "both" keeps the Hindi label
   * first and the English one after it, so a reader of either language can
   * follow the resume. */
  function headings(lang) {
    if (lang === 'en') return H.en;
    if (lang === 'hi') return H.hi;
    var out = {};
    Object.keys(H.hi).forEach(function (k) {
      if (k === 'declText') { out[k] = H.hi[k] + ' ' + H.en[k]; return; }
      if (k === 'present') { out[k] = H.hi[k] + ' / ' + H.en[k]; return; }
      out[k] = H.hi[k] + ' · ' + H.en[k];
    });
    return out;
  }

  /* A section heading as it is drawn: in "both" mode the English half is a
   * lighter line beside the Hindi one instead of a second shout. */
  function headingHtml(lang, key) {
    if (lang === 'en') return esc(H.en[key]);
    if (lang === 'hi') return esc(H.hi[key]);
    return esc(H.hi[key]) + '<span class="cv-h-en">' + esc(H.en[key]) + '</span>';
  }

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function trim(s) {
    return String(s == null ? '' : s).replace(/\s+/g, ' ').trim();
  }

  /* One item per line, or a comma-separated line - both are common when a
   * customer types skills at the counter. */
  function listOf(text) {
    return String(text || '')
      .split(/\n|,|·|;/)
      .map(trim)
      .filter(Boolean);
  }

  function linesOf(text) {
    return String(text || '')
      .split('\n')
      .map(trim)
      .filter(Boolean);
  }

  /* dd/mm/yyyy from the date input, so the resume reads the Indian way. */
  function dateShort(iso) {
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(iso || '').trim());
    if (!m) return trim(iso);
    return m[3] + '/' + m[2] + '/' + m[1];
  }

  function period(from, to, presentLabel) {
    var a = trim(from), b = trim(to);
    if (!a && !b) return '';
    if (!a) return b;
    if (!b) return a + ' – ' + (presentLabel || 'Present');
    return a + ' – ' + b;
  }

  var MONTHS_EN = ['January', 'February', 'March', 'April', 'May', 'June',
    'July', 'August', 'September', 'October', 'November', 'December'];
  var MONTHS_HI = ['जनवरी', 'फ़रवरी', 'मार्च', 'अप्रैल', 'मई', 'जून',
    'जुलाई', 'अगस्त', 'सितंबर', 'अक्टूबर', 'नवंबर', 'दिसंबर'];

  /* Owner's rule: the resume prints the YEAR only. The month dropdown is the
   * user's own note; it is never printed, chosen or not, so there is no gap
   * and no half-filled date on the page. */
  function passOut(row) {
    return trim(row && row.year);
  }

  /* Percentage from the two marks fields. null when it cannot be worked out. */
  function percentOf(row) {
    var max = parseFloat(row && row.maxMarks);
    var got = parseFloat(row && row.obtainedMarks);
    if (!(max > 0) || !(got >= 0) || got > max) return null;
    return Math.round((got / max) * 1000) / 10;
  }

  /* What the resume prints for the result: a percentage, a CGPA, or nothing. */
  function resultOf(row, lang) {
    if (!row) return '';
    if (row.rtype === 'cgpa') {
      var c = trim(row.cgpa);
      if (!c) return '';
      return 'CGPA ' + c + (trim(row.cgpaOut) ? '/' + trim(row.cgpaOut) : '');
    }
    var p = percentOf(row);
    if (p != null) return p + '%';
    return trim(row.marks);
  }

  function photoSrc(url) {
    var s = String(url || '');
    return /^data:image\/(jpeg|png|webp);base64,/i.test(s) ? s : '';
  }

  var ICON = {
    phone: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6.6 3h2.6l1.4 4-2 1.4a12 12 0 0 0 6 6L16 12.4l4 1.4v2.6A2.6 2.6 0 0 1 17.4 19C10.6 18.6 5.4 13.4 5 6.6A2.6 2.6 0 0 1 6.6 3z"/></svg>',
    mail: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 6h18v12H3z"/><path d="m3 7 9 6 9-6"/></svg>',
    pin: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 21s7-6.1 7-11a7 7 0 1 0-14 0c0 4.9 7 11 7 11z"/><circle cx="12" cy="10" r="2.6"/></svg>'
  };

  function sectionBlocks(blocks, key, title, items, headHtml) {
    if (!items.length) return;
    var first = items.shift();
    blocks.push({
      html: '<h2 class="cv-h">' + (headHtml || esc(title)) + '</h2>' + first.html,
      cls: 'b-sec ' + (first.cls || ''),
      section: key,
      title: title
    });
    items.forEach(function (it) {
      blocks.push({ html: it.html, cls: it.cls || '', section: key, title: title, cont: true });
    });
  }

  function bullets(items) {
    return items.map(function (text) {
      return { html: '<p class="cv-bullet">' + esc(text) + '</p>', cls: 'b-bullet' };
    });
  }

  /* The whole resume as blocks, in print order. */
  function buildUnits(d, opts) {
    d = d || {};
    opts = opts || {};
    var t = headings(opts.lang);
    var blocks = [];

    var name = trim(d.name);
    var role = trim(d.role);
    var photo = photoSrc(d.photo);
    var contact = [];
    if (trim(d.phone)) contact.push('<span class="cv-c">' + ICON.phone + esc(trim(d.phone)) + '</span>');
    if (trim(d.email)) contact.push('<span class="cv-c">' + ICON.mail + esc(trim(d.email)) + '</span>');
    if (trim(d.city)) contact.push('<span class="cv-c">' + ICON.pin + esc(trim(d.city)) + '</span>');

    var head = '<div class="cv-head' + (photo ? ' has-photo' : '') + '">' +
      '<div class="cv-id">' +
      '<h1>' + esc(name) + '</h1>' +
      (role ? '<p class="cv-role">' + esc(role) + '</p>' : '') +
      (contact.length ? '<div class="cv-contact">' + contact.join('') + '</div>' : '') +
      '</div>' +
      (photo ? '<img class="cv-photo" alt="" src="' + photo + '">' : '') +
      '</div>';
    blocks.push({ html: head, cls: 'b-head', section: 'head' });

    var facts = [];
    if (trim(d.father)) facts.push('<div class="cv-fact"><span>' + esc(t.father) + '</span><b>' + esc(trim(d.father)) + '</b></div>');
    if (trim(d.dob)) facts.push('<div class="cv-fact"><span>' + esc(t.dob) + '</span><b>' + esc(dateShort(d.dob)) + '</b></div>');
    if (trim(d.address)) facts.push('<div class="cv-fact wide"><span>' + esc(t.address) + '</span><b>' + esc(trim(d.address)) + '</b></div>');
    if (facts.length) sectionBlocks(blocks, 'personal', t.personal, [{ html: '<div class="cv-facts">' + facts.join('') + '</div>', cls: 'b-facts' }], headingHtml(opts.lang, 'personal'));

    var objective = linesOf(d.objective);
    if (objective.length) {
      sectionBlocks(blocks, 'objective', t.objective, objective.map(function (p) {
        return { html: '<p class="cv-para">' + esc(p) + '</p>', cls: 'b-para' };
      }), headingHtml(opts.lang, 'objective'));
    }

    var edu = (d.education || []).filter(function (r) { return trim(r.exam) || trim(r.board); }).map(function (r) {
      var meta = [trim(r.board), passOut(r, opts.lang), resultOf(r, opts.lang)].filter(Boolean).map(esc).join(' · ');
      return {
        html: '<div class="cv-entry"><p class="cv-entry-top"><b>' + esc(trim(r.exam) || '—') + '</b>' +
          (meta ? '<span class="cv-entry-meta">' + meta + '</span>' : '') + '</p></div>',
        cls: 'b-entry'
      };
    });
    if (edu.length) sectionBlocks(blocks, 'education', t.education, edu, headingHtml(opts.lang, 'education'));

    var exp = [];
    (d.experience || []).forEach(function (r) {
      var head2 = trim(r.role) || trim(r.org);
      if (!head2) return;
      var org = trim(r.org) && trim(r.role) ? '<span class="cv-entry-org">' + esc(trim(r.org)) + '</span>' : '';
      var per = period(r.from, r.to, t.present);
      exp.push({
        html: '<div class="cv-entry"><p class="cv-entry-top"><b>' + esc(head2) + '</b>' + org +
          (per ? '<span class="cv-entry-when">' + esc(per) + '</span>' : '') + '</p></div>',
        cls: 'b-entry'
      });
      linesOf(r.details).forEach(function (line) {
        exp.push({ html: '<p class="cv-bullet">' + esc(line) + '</p>', cls: 'b-bullet' });
      });
    });
    if (exp.length) sectionBlocks(blocks, 'experience', t.experience, exp, headingHtml(opts.lang, 'experience'));

    var skills = Array.isArray(d.skills)
      ? d.skills.map(trim).filter(Boolean)
      : listOf(d.skills);
    if (skills.length) {
      sectionBlocks(blocks, 'skills', t.skills, [{
        html: '<div class="cv-chips">' + skills.map(function (s) { return '<span>' + esc(s) + '</span>'; }).join('') + '</div>',
        cls: 'b-chips'
      }], headingHtml(opts.lang, 'skills'));
    }

    var langs = listOf(d.languages);
    if (langs.length) {
      sectionBlocks(blocks, 'languages', t.languages, [{
        html: '<p class="cv-inline">' + langs.map(esc).join(' · ') + '</p>',
        cls: 'b-inline'
      }], headingHtml(opts.lang, 'languages'));
    }

    var ach = linesOf(d.achievements);
    if (ach.length) sectionBlocks(blocks, 'achievements', t.achievements, bullets(ach), headingHtml(opts.lang, 'achievements'));

    if (d.declaration !== false) {
      var place = trim(d.place);
      var date = dateShort(d.date);
      sectionBlocks(blocks, 'declaration', t.declaration, [{
        html: '<p class="cv-para">' + esc(t.declText) + '</p>' +
          '<div class="cv-sign">' +
          '<div class="cv-sign-left">' + (place ? '<span>' + esc(t.place) + ': <b>' + esc(place) + '</b></span>' : '') +
          (date ? '<span>' + esc(t.date) + ': <b>' + esc(date) + '</b></span>' : '') + '</div>' +
          '<div class="cv-sign-right"><span class="cv-sign-line"></span><span>' + esc(t.signature) + '</span></div>' +
          '</div>',
        cls: 'b-decl'
      }], headingHtml(opts.lang, 'declaration'));
    }

    return blocks;
  }

  /* Greedy packing. heightOf(block, atPageStart) returns the block's height
   * in px, including the continuation heading a page-start block needs. */
  function packPages(blocks, pageHeight, heightOf) {
    var pages = [], cur = [], used = 0;
    for (var i = 0; i < blocks.length; i++) {
      var atStart = cur.length === 0;
      var h = heightOf(blocks[i], atStart, i);
      if (!atStart && used + h > pageHeight) {
        pages.push(cur);
        cur = [];
        used = 0;
        atStart = true;
        h = heightOf(blocks[i], true, i);
      }
      cur.push(blocks[i]);
      used += h;
    }
    if (cur.length) pages.push(cur);
    return pages;
  }

  var api = {
    LANGS: LANGS,
    headings: headings,
    headingHtml: headingHtml,
    esc: esc,
    trim: trim,
    listOf: listOf,
    linesOf: linesOf,
    dateShort: dateShort,
    period: period,
    passOut: passOut,
    percentOf: percentOf,
    resultOf: resultOf,
    MONTHS: MONTHS_EN,
    photoSrc: photoSrc,
    buildUnits: buildUnits,
    packPages: packPages
  };

  global.ResumeModel = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
