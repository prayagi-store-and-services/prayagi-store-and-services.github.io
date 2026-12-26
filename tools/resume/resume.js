/* Resume / CV builder - the page.
 *
 * One document is drawn once and used twice: the A4 sheets in the preview
 * are the same nodes that go to the printer, so what the customer sees is
 * what the PDF holds. Content is measured in real pixels and packed into
 * sheets here; ResumeModel only decides what the blocks are.
 *
 * The tool runs in English by default (a resume goes to an employer, and
 * employers ask for English). The language switch still offers Hindi, and
 * switches this form's own labels with it.
 *
 * Files never leave the browser: the photo is read with UploadGuard (real
 * type from the bytes, fresh name, drawn again through a canvas) and the
 * result is a data URL inside the page. The draft lives in localStorage.
 */
(function () {
  'use strict';

  var M = window.ResumeModel;
  var U = window.UploadGuard;
  var $ = function (sel, root) { return (root || document).querySelector(sel); };
  var $$ = function (sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); };

  var DRAFT_KEY = 'prayagi.resume.v1';

  var I18N = {
    en: {
      'hero-eyebrow': 'Free tool · for job applications',
      'hero-title': 'Resume / CV builder',
      'hero-lead': 'Fill the form and the real A4 page builds beside it. Add a photo, education, experience and skills; choose English or Hindi. What you see here is exactly what the PDF holds.',
      'privacy': 'Your details and photo are never uploaded. The whole resume is built in your browser; a draft stays only on this phone or computer.',
      's1': 'Photo', 's2': 'Personal details', 's3': 'Career objective', 's4': 'Education',
      's5': 'Work experience', 's6': 'Skills, languages and achievements', 's7': 'Look of the resume',
      'optional': '(optional)',
      'photo-hint': 'Choose a passport-size photo. It goes in the top-right corner; you set the crop and zoom yourself.',
      'no-photo': 'No photo', 'choose-photo': 'Choose photo', 'remove': 'Remove',
      'l-name': 'Full name *', 'ph-name': 'Your full name',
      'l-role': 'Post applied for', 'ph-role': 'Computer Operator',
      'l-phone': 'Mobile', 'ph-phone': '10-digit mobile number',
      'l-email': 'Email', 'ph-email': 'you@email.com',
      'l-father': "Father's name", 'l-dob': 'Date of birth',
      'l-city': 'City <span class="hint">(in the contact line)</span>', 'ph-city': 'City, district',
      'l-address': 'Full address', 'ph-address': 'House no., locality, city, PIN',
      'l-objective': 'Two or three lines about you <span class="hint">(one paragraph)</span>',
      'ph-objective': 'I am hard-working and quick to learn. I have three years of experience with computer work, documents and dealing with customers. I want to do good work and grow with your organisation.',
      'edu-hint': 'Keep the highest qualification at the top. Add one row for each degree; the percentage works itself out.',
      'edu-add': '+ Add education',
      'edu-month': 'Pass out month', 'edu-year': 'Pass out year', 'edu-rtype': 'Result type',
      'edu-max': 'Maximum marks', 'edu-got': 'Marks obtained', 'edu-percent': 'Percentage',
      'edu-cgpa': 'CGPA', 'edu-out': 'Out of', 'edu-cgpa-show': 'On the resume',
      'skill-add': '+ Add skill', 'ph-skill': 'Excel, Hindi typing, customer service...',
      'exp-hint': 'If this is your first job, leave this part out.', 'exp-add': '+ Add experience',
      'l-skills': 'Skills',
      'ph-skills': 'Computer operating, MS Word, Excel, Hindi typing, data entry, customer service',
      'l-languages': 'Languages <span class="hint">(comma separated)</span>', 'ph-languages': 'Hindi, English',
      'l-achievements': 'Achievements / anything else <span class="hint">(one per line)</span>',
      'ph-achievements': "NCC 'B' certificate\nSecond place in the district Hindi typing competition",
      'l-lang': 'Language', 'lang-en': 'English', 'lang-hi': 'हिंदी', 'lang-both': 'Both',
      'l-accent': 'Colour', 'accent-navy': 'Navy', 'accent-teal': 'Teal', 'accent-maroon': 'Maroon',
      'l-place': 'Place', 'ph-place': 'City', 'l-date': 'Date',
      'l-decl': 'Add a declaration line and a signature line at the bottom',
      'l-brand': 'Shop strip at the bottom of every page - "Prepared at: Prayagi Store &amp; Services · 92359 39809"',
      'btn-pdf': 'Download PDF', 'btn-print': 'Print', 'btn-reset': 'Start new (clear draft)',
      'pdf-note': 'The print window opens for the PDF - choose <b>"Save as PDF"</b> under <b>Destination</b>. On a phone, Chrome shows "Print" then "Save as PDF". The saved PDF matches the preview exactly (A4, same font, same margins).',
      'zoom': 'Full size', 'zoom-fit': 'Fit to width',
      'empty-title': 'Your resume appears here',
      'empty-text': 'Type a name and the real A4 page starts building - what you see is what the PDF will be.',
      'crop-title': 'Crop the photo', 'crop-hint': 'Keep the face in the middle. Drag the photo and use zoom to adjust.',
      'crop-zoom': 'Zoom', 'crop-save': 'Use photo', 'crop-cancel': 'Cancel',
      'row-remove': 'Remove',
      'edu-exam': 'Exam / degree', 'ph-edu-exam': 'High school / Intermediate / B.A.',
      'edu-board': 'Board / institution', 'ph-edu-board': 'UP Board, Prayagraj',
      'edu-year': 'Year', 'ph-edu-year': '2018',
      'edu-marks': 'Percentage / grade', 'ph-edu-marks': '78%',
      'exp-role': 'Job title', 'ph-exp-role': 'Computer Operator',
      'exp-org': 'Company / shop', 'ph-exp-org': 'ABC Computers, Prayagraj',
      'exp-from': 'From (year)', 'ph-exp-from': '2021',
      'exp-to': 'To (blank = present)', 'ph-exp-to': '2023',
      'exp-details': 'What you did <span class="hint">(one per line)</span>',
      'ph-exp-details': 'Data entry and preparing documents\nTalking to customers on the phone',
      'err-edu-year': 'Choose the pass out year in education row {n} - a year is needed, the month can stay empty.',
      'err-exp-year': 'Choose the start year in experience row {n}.',
      'still-here': 'Still working here',
      'st-photo-ok': 'Photo added.', 'st-photo-fail': 'This photo could not be opened - choose another.',
      'st-photo-load': 'The photo check did not load - refresh the page.',
      'st-need-name': 'Fill in a name and the details first, then the PDF can be made.',
      'st-printing': 'The print window is opening - choose "Save as PDF".',
      'st-draft': 'Your earlier draft was loaded. To start fresh, press "Start new (clear draft)".',
      'st-reset': 'Draft cleared - start a new resume.',
      'st-confirm': 'The draft and everything filled in will be deleted. Start a new resume?',
      'count-one': 'A4 · 1 page', 'count-many': 'A4 · {n} pages'
    },
    hi: {
      'hero-eyebrow': 'फ्री टूल · नौकरी के लिए',
      'hero-title': 'रिज़्यूमे / CV बिल्डर',
      'hero-lead': 'नीचे फ़ॉर्म भरते जाइए — साथ में असली A4 रिज़्यूमे बनता जाएगा। फ़ोटो, शिक्षा, अनुभव, कौशल सब जोड़िए; भाषा हिंदी, English या दोनों चुनिए। जो दिख रहा है, ठीक वही PDF सेव होगी।',
      'privacy': 'आपकी जानकारी और फ़ोटो कहीं अपलोड नहीं होते। पूरा रिज़्यूमे आपके ब्राउज़र में ही बनता है; ड्राफ़्ट सिर्फ़ इसी फ़ोन/कंप्यूटर में सुरक्षित रहता है।',
      's1': 'फ़ोटो', 's2': 'व्यक्तिगत जानकारी', 's3': 'करियर उद्देश्य', 's4': 'शिक्षा',
      's5': 'कार्य अनुभव', 's6': 'कौशल, भाषा और उपलब्धियाँ', 's7': 'रिज़्यूमे का रूप',
      'optional': '(वैकल्पिक)',
      'photo-hint': 'पासपोर्ट साइज़ फ़ोटो चुनिए। फ़ोटो ऊपर-दाएँ कोने में लगेगी — क्रॉप और ज़ूम आप खुद सेट करेंगे।',
      'no-photo': 'फ़ोटो नहीं', 'choose-photo': 'फ़ोटो चुनें', 'remove': 'हटाएँ',
      'l-name': 'पूरा नाम *', 'ph-name': 'आपका पूरा नाम',
      'l-role': 'पद जिसके लिए आवेदन', 'ph-role': 'Computer Operator',
      'l-phone': 'मोबाइल', 'ph-phone': '10 अंकों का मोबाइल नंबर',
      'l-email': 'ईमेल', 'ph-email': 'aapka@email.com',
      'l-father': 'पिता का नाम', 'l-dob': 'जन्म तिथि',
      'l-city': 'शहर <span class="hint">(संपर्क पंक्ति में)</span>', 'ph-city': 'शहर, ज़िला',
      'l-address': 'पूरा पता', 'ph-address': 'मकान नं., मोहल्ला, शहर, पिन',
      'l-objective': '2–3 लाइन में अपने बारे में <span class="hint">(एक पैराग्राफ़ में लिखें)</span>',
      'ph-objective': 'मैं मेहनती और सीखने के लिए तैयार रहने वाला कर्मचारी हूँ। कंप्यूटर का काम, दस्तावेज़ तैयार करना और ग्राहक से बात करने का तीन साल का अनुभव है। आपकी संस्था में अच्छा काम करके आगे बढ़ना चाहता हूँ।',
      'edu-hint': 'आख़िरी (सबसे ऊँची) योग्यता सबसे ऊपर रखें। हर डिग्री के लिए एक पंक्ति जोड़ें; प्रतिशत अपने आप निकल जाएगा।',
      'edu-add': '+ शिक्षा जोड़ें',
      'edu-month': 'पास होने का महीना', 'edu-year': 'पास होने का साल', 'edu-rtype': 'नतीजा किस तरह',
      'edu-max': 'पूरे अंक', 'edu-got': 'मिले अंक', 'edu-percent': 'प्रतिशत',
      'edu-cgpa': 'CGPA', 'edu-out': 'कितने का', 'edu-cgpa-show': 'रिज़्यूमे पर',
      'skill-add': '+ कौशल जोड़ें', 'ph-skill': 'Excel, हिंदी टाइपिंग, ग्राहक सेवा...',
      'exp-hint': 'नई नौकरी है तो यह हिस्सा छोड़ दें।', 'exp-add': '+ अनुभव जोड़ें',
      'l-skills': 'कौशल',
      'ph-skills': 'कंप्यूटर ऑपरेटिंग, MS Word, Excel, हिंदी टाइपिंग, डेटा एंट्री, ग्राहक सेवा',
      'l-languages': 'भाषाएँ <span class="hint">(कॉमा से अलग)</span>', 'ph-languages': 'हिंदी, English',
      'l-achievements': 'उपलब्धियाँ / अतिरिक्त जानकारी <span class="hint">(एक-एक लाइन में)</span>',
      'ph-achievements': 'NCC “B” सर्टिफिकेट\nजिला स्तरीय हिंदी टाइपिंग प्रतियोगिता में दूसरा स्थान',
      'l-lang': 'भाषा', 'lang-en': 'English', 'lang-hi': 'हिंदी', 'lang-both': 'दोनों',
      'l-accent': 'रंग', 'accent-navy': 'नेवी', 'accent-teal': 'टील', 'accent-maroon': 'मैरून',
      'l-place': 'स्थान', 'ph-place': 'शहर', 'l-date': 'दिनांक',
      'l-decl': 'नीचे घोषणा (Declaration) और हस्ताक्षर की पंक्ति जोड़ें',
      'l-brand': 'हर पेज के नीचे दुकान की पट्टी — “तैयार: Prayagi Store &amp; Services · 92359 39809”',
      'btn-pdf': 'PDF डाउनलोड करें', 'btn-print': 'प्रिंट करें', 'btn-reset': 'नया (ड्राफ़्ट साफ़ करें)',
      'pdf-note': 'PDF के लिए प्रिंट विंडो खुलेगी — <b>Destination</b> में <b>“Save as PDF”</b> चुनिए। मोबाइल Chrome में ऊपर “Print” → “Save as PDF”। सेव हुई PDF बिल्कुल साथ दिख रहे प्रीव्यू जैसी होगी (A4, वही फ़ॉन्ट, वही हाशिया)।',
      'zoom': 'पूरा साइज़', 'zoom-fit': 'फ़िट करें',
      'empty-title': 'यहाँ आपका रिज़्यूमे बनेगा',
      'empty-text': 'नाम भरते ही असली A4 पेज दिखने लगेगा — जैसा यहाँ दिखेगा, वैसी ही PDF बनेगी।',
      'crop-title': 'फ़ोटो क्रॉप करें', 'crop-hint': 'चेहरा बीच में रखें। फ़ोटो को खींचकर (drag) और ज़ूम से ठीक कीजिए।',
      'crop-zoom': 'ज़ूम', 'crop-save': 'फ़ोटो लगाएँ', 'crop-cancel': 'रद्द करें',
      'row-remove': 'हटाएँ',
      'edu-exam': 'परीक्षा / डिग्री', 'ph-edu-exam': 'हाई स्कूल / इंटरमीडिएट / B.A.',
      'edu-board': 'बोर्ड / संस्थान', 'ph-edu-board': 'UP बोर्ड, प्रयागराज',
      'edu-year': 'वर्ष', 'ph-edu-year': '2018',
      'edu-marks': 'प्रतिशत / ग्रेड', 'ph-edu-marks': '78%',
      'exp-role': 'पद', 'ph-exp-role': 'Computer Operator',
      'exp-org': 'कंपनी / दुकान', 'ph-exp-org': 'ABC कंप्यूटर, प्रयागराज',
      'exp-from': 'से (साल)', 'ph-exp-from': '2021',
      'exp-to': 'तक (खाली = अब तक)', 'ph-exp-to': '2023',
      'exp-details': 'काम क्या किया <span class="hint">(एक-एक लाइन में)</span>',
      'ph-exp-details': 'डेटा एंट्री और दस्तावेज़ तैयार करना\nग्राहकों से फ़ोन पर बात करना',
      'err-edu-year': 'शिक्षा की पंक्ति {n} में पास होने का साल चुनें — साल ज़रूरी है, महीना खाली छोड़ सकते हैं।',
      'err-exp-year': 'अनुभव की पंक्ति {n} में शुरू का साल चुनें।',
      'still-here': 'अभी यहीं काम कर रहे हैं',
      'st-photo-ok': 'फ़ोटो लग गई।', 'st-photo-fail': 'यह फ़ोटो खुल नहीं पाई — दूसरी चुनें।',
      'st-photo-load': 'फ़ोटो की जाँच लोड नहीं हुई — पेज रीफ़्रेश करें।',
      'st-need-name': 'पहले नाम और जानकारी भरें, फिर PDF बनेगी।',
      'st-printing': 'प्रिंट विंडो खुल रही है — “Save as PDF” चुनिए।',
      'st-draft': 'पिछला ड्राफ़्ट लोड हुआ। नया शुरू करना हो तो “नया (ड्राफ़्ट साफ़ करें)” दबाएँ।',
      'st-reset': 'ड्राफ़्ट साफ़ हो गया — नया रिज़्यूमे शुरू कीजिए।',
      'st-confirm': 'ड्राफ़्ट और भरी हुई जानकारी मिट जाएगी। नया रिज़्यूमे शुरू करें?',
      'count-one': 'A4 · 1 पेज', 'count-many': 'A4 · {n} पेज'
    }
  };

  var state = {
    lang: 'en',        /* resume headings: en | hi | both */
    ui: 'en',          /* the form's own language: en | hi */
    accent: 'navy',
    photo: '',
    wide: false
  };

  function T(key) {
    var d = I18N[state.ui] || I18N.en;
    return d[key] != null ? d[key] : (I18N.en[key] != null ? I18N.en[key] : '');
  }

  var pagesEl, stageEl, emptyEl, countEl, measurePage, measureInner, printRoot;
  var pageW = 0, pageH = 0, contH = 0;
  var renderTimer = null, saveTimer = null;

  /* ------------------------------------------------------------------ form */

  function yearsList() {
    var now = new Date().getFullYear() + 1, out = [];
    for (var y = now; y >= 1990; y--) out.push(String(y));
    return out;
  }

  function optionsHtml(list, blank) {
    return (blank ? '<option value="">' + blank + '</option>' : '') +
      list.map(function (v) { return '<option value="' + v + '">' + v + '</option>'; }).join('');
  }

  function eduRow(data) {
    data = data || {};
    var row = document.createElement('div');
    row.className = 'rb-row';
    row.innerHTML =
      '<button class="rb-del" type="button" data-del data-i18n="row-remove">Remove</button>' +
      '<div class="rb-field"><label data-i18n="edu-exam">Exam / degree</label><input type="text" data-k="exam" data-i18n-ph="ph-edu-exam"></div>' +
      '<div class="rb-field"><label data-i18n="edu-board">Board / institution</label><input type="text" data-k="board" data-i18n-ph="ph-edu-board"></div>' +
      '<div class="rb-3">' +
      '<div class="rb-field"><label data-i18n="edu-month">Pass out month</label><select data-k="month"></select></div>' +
      '<div class="rb-field"><label data-i18n="edu-year">Pass out year</label><select data-k="year"></select></div>' +
      '<div class="rb-field"><label data-i18n="edu-rtype">Result type</label><select data-k="rtype">' +
      '<option value="marks">Marks</option><option value="cgpa">CGPA</option></select></div>' +
      '</div>' +
      '<div class="rb-3" data-marks>' +
      '<div class="rb-field"><label data-i18n="edu-max">Maximum marks</label><input type="number" min="0" step="1" data-k="maxMarks"></div>' +
      '<div class="rb-field"><label data-i18n="edu-got">Marks obtained</label><input type="number" min="0" step="1" data-k="obtainedMarks"></div>' +
      '<div class="rb-field"><label data-i18n="edu-percent">Percentage</label><output class="rb-percent" data-percent>-</output></div>' +
      '</div>' +
      '<div class="rb-3" data-cgpa hidden>' +
      '<div class="rb-field"><label data-i18n="edu-cgpa">CGPA</label><input type="number" min="0" step="0.01" data-k="cgpa"></div>' +
      '<div class="rb-field"><label data-i18n="edu-out">Out of</label><select data-k="cgpaOut"><option>10</option><option>5</option><option>4</option></select></div>' +
      '<div class="rb-field"><label data-i18n="edu-cgpa-show">On the resume</label><output class="rb-percent" data-cgpa-out>-</output></div>' +
      '</div>';

    var monthSel = $('[data-k="month"]', row);
    var yearSel = $('[data-k="year"]', row);
    monthSel.innerHTML = '<option value="">-</option>' + M.MONTHS.map(function (n, i) {
      return '<option value="' + (i + 1) + '">' + n + '</option>';
    }).join('');
    yearSel.innerHTML = '<option value="">-</option>' + optionsHtml(yearsList());

    fill(row, data);
    if (!monthSel.value && data.month) monthSel.value = String(data.month);
    if (!yearSel.value && data.year) yearSel.value = String(data.year);
    var rtype = $('[data-k="rtype"]', row);
    if (!rtype.value) rtype.value = 'marks';
    syncEduRow(row);
    return row;
  }

  /* Marks/CGPA switch and the live percentage for one education row. */
  function syncEduRow(row) {
    if (!row) return;
    var rtype = $('[data-k="rtype"]', row).value;
    $('[data-marks]', row).hidden = rtype === 'cgpa';
    $('[data-cgpa]', row).hidden = rtype !== 'cgpa';
    var out = $('[data-percent]', row);
    var p = M.percentOf({ maxMarks: $('[data-k="maxMarks"]', row).value, obtainedMarks: $('[data-k="obtainedMarks"]', row).value });
    out.textContent = p == null ? '-' : p + '%';
    out.classList.toggle('is-empty', p == null);
    var cg = $('[data-cgpa-out]', row);
    var c = $('[data-k="cgpa"]', row).value;
    var o = $('[data-k="cgpaOut"]', row).value;
    cg.textContent = M.trim(c) ? 'CGPA ' + c + '/' + o : '-';
    cg.classList.toggle('is-empty', !M.trim(c));
  }

  function skillRow(value) {
    var row = document.createElement('div');
    row.className = 'rb-skill';
    row.innerHTML = '<input type="text" data-k="skill" data-i18n-ph="ph-skill">' +
      '<button class="rb-del is-inline" type="button" data-del-skill data-i18n="row-remove">Remove</button>';
    $('input', row).value = value || '';
    return row;
  }

  function expRow(data) {
    data = data || {};
    var row = document.createElement('div');
    row.className = 'rb-row';
    row.innerHTML =
      '<button class="rb-del" type="button" data-del data-i18n="row-remove">Remove</button>' +
      '<div class="rb-field"><label data-i18n="exp-role">Job title</label><input type="text" data-k="role" data-i18n-ph="ph-exp-role"></div>' +
      '<div class="rb-field"><label data-i18n="exp-org">Company / shop</label><input type="text" data-k="org" data-i18n-ph="ph-exp-org"></div>' +
      '<div class="rb-2">' +
      '<div class="rb-field"><label data-i18n="exp-from">From (year)</label><select data-k="from"></select></div>' +
      '<div class="rb-field"><label data-i18n="exp-to">To (blank = present)</label><select data-k="to"></select></div>' +
      '</div>' +
      '<div class="rb-field"><label data-i18n="exp-details">What you did</label><textarea data-k="details" data-i18n-ph="ph-exp-details"></textarea></div>';
    var years = yearsList();
    $('[data-k="from"]', row).innerHTML = '<option value="">-</option>' + optionsHtml(years);
    $('[data-k="to"]', row).innerHTML = '<option value="">' + T('still-here') + '</option>' + optionsHtml(years);
    fill(row, data);
    return row;
  }

  function fill(row, data) {
    $$('[data-k]', row).forEach(function (el) { el.value = data[el.getAttribute('data-k')] || ''; });
  }

  function readRow(row) {
    var out = {};
    $$('[data-k]', row).forEach(function (el) { out[el.getAttribute('data-k')] = el.value; });
    return out;
  }

  function rowsOf(container) {
    return $$('.rb-row', container).map(readRow);
  }

  function collect() {
    return {
      name: $('#f-name').value,
      role: $('#f-role').value,
      phone: $('#f-phone').value,
      email: $('#f-email').value,
      father: $('#f-father').value,
      dob: $('#f-dob').value,
      city: $('#f-city').value,
      address: $('#f-address').value,
      objective: $('#f-objective').value,
      education: rowsOf($('#edu-rows')),
      experience: rowsOf($('#exp-rows')),
      skills: $$('.rb-skill input', $('#skill-rows')).map(function (el) { return el.value; }).filter(function (v) { return M.trim(v); }),
      languages: $('#f-languages').value,
      achievements: $('#f-achievements').value,
      place: $('#f-place').value,
      date: $('#f-date').value,
      declaration: $('#f-decl').checked,
      brand: $('#f-brand').checked,
      lang: state.lang,
      accent: state.accent,
      photo: state.photo
    };
  }

  function apply(d) {
    if (!d) return;
    ['name', 'role', 'phone', 'email', 'father', 'dob', 'city', 'address', 'objective',
      'skills', 'languages', 'achievements', 'place', 'date'].forEach(function (k) {
      var el = $('#f-' + k);
      if (el && typeof d[k] === 'string') el.value = d[k];
    });
    if (typeof d.declaration === 'boolean') $('#f-decl').checked = d.declaration;
    if (typeof d.brand === 'boolean') $('#f-brand').checked = d.brand;
    if (M.LANGS.indexOf(d.lang) > -1) setSeg('#rb-lang', 'lang', d.lang);
    if (d.accent) setSeg('#rb-accent', 'accent', d.accent);
    if (d.photo && M.photoSrc(d.photo)) setPhoto(d.photo);

    $('#edu-rows').innerHTML = '';
    (d.education && d.education.length ? d.education : [{}]).forEach(function (r) {
      $('#edu-rows').appendChild(eduRow(r));
    });
    $('#exp-rows').innerHTML = '';
    (d.experience || []).forEach(function (r) {
      $('#exp-rows').appendChild(expRow(r));
    });
    $('#skill-rows').innerHTML = '';
    var sk = Array.isArray(d.skills) ? d.skills : M.listOf(d.skills);
    (sk.length ? sk : ['']).forEach(function (v) {
      $('#skill-rows').appendChild(skillRow(v));
    });
  }

  /* Year is required, month is optional. Returns the first problem, if any. */
  function validate() {
    var problems = [];
    $$('.rb-row', $('#edu-rows')).forEach(function (row, i) {
      var filled = ['exam', 'board', 'maxMarks', 'obtainedMarks', 'cgpa'].some(function (k) {
        return M.trim($('[data-k="' + k + '"]', row).value);
      });
      var year = $('[data-k="year"]', row);
      year.classList.remove('is-invalid');
      if (filled && !M.trim(year.value)) {
        year.classList.add('is-invalid');
        problems.push({ el: year, text: T('err-edu-year').replace('{n}', i + 1) });
      }
    });
    $$('.rb-row', $('#exp-rows')).forEach(function (row, i) {
      var filled = ['role', 'org', 'details'].some(function (k) {
        return M.trim($('[data-k="' + k + '"]', row).value);
      });
      var from = $('[data-k="from"]', row);
      from.classList.remove('is-invalid');
      if (filled && !M.trim(from.value)) {
        from.classList.add('is-invalid');
        problems.push({ el: from, text: T('err-exp-year').replace('{n}', i + 1) });
      }
    });
    return problems;
  }

  function setSeg(sel, key, value) {
    state[key] = value;
    $$('button', $(sel)).forEach(function (b) {
      b.setAttribute('aria-pressed', String(b.getAttribute('data-' + key) === value));
    });
  }

  /* The form speaks the same language as the chosen resume. */
  function applyLang() {
    state.ui = state.lang === 'hi' ? 'hi' : 'en';
    document.documentElement.lang = state.ui;
    $$('[data-i18n]').forEach(function (el) { el.innerHTML = T(el.getAttribute('data-i18n')); });
    $$('[data-i18n-ph]').forEach(function (el) { el.placeholder = T(el.getAttribute('data-i18n-ph')); });
    var prev = $('#rb-photo-prev');
    if (prev && !state.photo) { prev.hidden = true; prev.textContent = ''; }
    var zoom = $('#rb-zoom');
    if (zoom) zoom.textContent = state.wide ? T('zoom-fit') : T('zoom');
    setStatus('');
  }

  /* --------------------------------------------------------------- the page */

  function buildMeasurePage() {
    measurePage = document.createElement('div');
    measurePage.className = 'page';
    measurePage.setAttribute('aria-hidden', 'true');
    measurePage.style.cssText = 'position:absolute;left:-10000px;top:0;visibility:hidden;';
    measureInner = document.createElement('div');
    measureInner.className = 'page-inner';
    var foot = document.createElement('div');
    foot.className = 'page-foot';
    foot.innerHTML = '<span>1</span><span>1 / 1</span>';
    measurePage.appendChild(measureInner);
    measurePage.appendChild(foot);
    document.body.appendChild(measurePage);
    pageW = measurePage.offsetWidth;
    pageH = measurePage.offsetHeight;
  }

  /* Heights of every block, measured once in the real sheet width. Each
   * block's height is the distance to the next block's top, so margins that
   * collapse between neighbours are counted exactly once. */
  function measureBlocks(blocks) {
    measureInner.innerHTML = '';
    var els = blocks.map(function (b) {
      var el = document.createElement('div');
      el.className = 'b ' + (b.cls || '');
      el.innerHTML = b.html;
      measureInner.appendChild(el);
      return el;
    });
    var rects = els.map(function (el) { return el.getBoundingClientRect(); });
    var heights = els.map(function (el, i) {
      if (i < els.length - 1) return Math.max(0, rects[i + 1].top - rects[i].top);
      var mb = parseFloat(getComputedStyle(el).marginBottom || '0') || 0;
      return rects[i].height + mb;
    });
    /* the continuation line a page-start block carries, measured on its own */
    measureInner.innerHTML = '<h2 class="cv-h cont">' + M.esc('…') + '</h2>';
    var probe = measureInner.firstChild;
    contH = probe ? probe.getBoundingClientRect().height + 2 : 0;
    measureInner.innerHTML = '';
    return heights;
  }

  function render() {
    var data = collect();
    var blocks = M.buildUnits(data, { lang: state.lang });

    emptyEl.hidden = !!M.trim(data.name);
    if (!M.trim(data.name)) {
      pagesEl.innerHTML = '';
      printRoot.innerHTML = '';
      countEl.textContent = 'A4';
      return;
    }

    var avail = measureInner.clientHeight || (pageH - 200);
    var heights = measureBlocks(blocks);
    blocks.forEach(function (b, i) { b._h = heights[i]; });

    var pages = M.packPages(blocks, avail, function (b, atStart) {
      return b._h + (atStart && b.cont ? contH : 0);
    });

    var t = M.headings(state.lang);
    pagesEl.innerHTML = '';

    pages.forEach(function (pageBlocks, pi) {
      var page = document.createElement('div');
      page.className = 'page';
      page.setAttribute('data-accent', state.accent);

      var inner = document.createElement('div');
      inner.className = 'page-inner';
      if (pi > 0 && pageBlocks[0].cont) {
        var cont = document.createElement('h2');
        cont.className = 'cv-h cont';
        cont.textContent = (pageBlocks[0].title || '') + ' · ' + t.continued;
        inner.appendChild(cont);
      }
      pageBlocks.forEach(function (b) {
        var el = document.createElement('div');
        el.className = 'b ' + (b.cls || '');
        el.innerHTML = b.html;
        inner.appendChild(el);
      });

      var foot = document.createElement('div');
      foot.className = 'page-foot';
      var brand = window.PrintBrand ? window.PrintBrand.text : 'प्रयागी स्टोर एंड सर्विसेज · 9235939809';
      foot.innerHTML = '<span class="brand">' + brand + '</span><span>' +
        (pi + 1) + ' / ' + pages.length + '</span>';

      page.appendChild(inner);
      page.appendChild(foot);

      var wrap = document.createElement('div');
      wrap.className = 'rb-page-wrap';
      wrap.appendChild(page);
      pagesEl.appendChild(wrap);
    });

    countEl.textContent = pages.length === 1 ? T('count-one') : T('count-many').replace('{n}', pages.length);
    scalePages();
    /* the printer copy is kept in step with the screen, so a print that never
       fires beforeprint (some browsers, some mobile shells) still prints the
       same sheets the customer is looking at */
    preparePrint();
  }

  function scalePages() {
    if (!pagesEl || !stageEl) return;
    var wraps = $$('.rb-page-wrap', pagesEl);
    if (!wraps.length) return;
    if (!pageW) { pageW = 793.7; pageH = 1122.5; }
    var pad = 24;
    var room = Math.max(160, stageEl.clientWidth - pad);
    var k = state.wide ? 1 : Math.min(1, room / pageW);
    wraps.forEach(function (w) {
      var page = w.firstChild;
      page.style.transformOrigin = 'top left';
      page.style.transform = k === 1 ? 'none' : 'scale(' + k + ')';
      w.style.width = (pageW * k) + 'px';
      w.style.height = (pageH * k) + 'px';
    });
  }

  function scheduleRender() {
    if (renderTimer) clearTimeout(renderTimer);
    renderTimer = setTimeout(function () { renderTimer = null; render(); }, 140);
  }

  function scheduleSave() {
    if (saveTimer) clearTimeout(saveTimer);
    saveTimer = setTimeout(function () {
      saveTimer = null;
      try { localStorage.setItem(DRAFT_KEY, JSON.stringify(collect())); } catch (e) { /* full or blocked */ }
    }, 600);
  }

  function changed() {
    scheduleRender();
    scheduleSave();
  }

  /* ------------------------------------------------------------------ print */

  function preparePrint() {
    var pages = $$('.page', pagesEl);
    printRoot.innerHTML = '';
    pages.forEach(function (p) {
      var clone = p.cloneNode(true);
      clone.style.transform = '';
      printRoot.appendChild(clone);
    });
    return pages.length;
  }

  function doPrint() {
    var problems = validate();
    if (problems.length) {
      setStatus(problems[0].text, 'err');
      problems[0].el.focus();
      problems[0].el.scrollIntoView({ block: 'center', behavior: 'smooth' });
      return;
    }
    var n = preparePrint();
    if (!n) {
      setStatus(T('st-need-name'), 'err');
      return;
    }
    setStatus(T('st-printing'), 'ok');
    setTimeout(function () { window.print(); }, 60);
  }

  function setStatus(text, kind) {
    var el = $('#rb-status');
    if (!el) return;
    el.textContent = text || '';
    el.className = 'rb-status' + (kind ? ' ' + kind : '');
  }

  /* ------------------------------------------------------------------ photo */

  var crop = { img: null, zoom: 1, ox: 0, oy: 0, drag: null, url: '' };

  function openCropper(file) {
    var st = $('#rb-photo-status');
    st.textContent = '';
    st.className = 'rb-status';
    if (!U) { st.textContent = T('st-photo-load'); st.className = 'rb-status err'; return; }
    U.checkFile(file, { allow: ['image'] }, function (err) {
      st.textContent = state.ui === 'en'
        ? 'This file is not a photo, or it is too large. Choose a JPG or PNG.'
        : err;
      st.className = 'rb-status err';
    }).then(function (ok) {
      if (!ok) return null;
      return U.reencodeImage(file, { maxDim: 1400, quality: 0.9 });
    }).then(function (blob) {
      if (!blob) return;
      if (crop.url) URL.revokeObjectURL(crop.url);
      crop.url = URL.createObjectURL(blob);
      var img = new Image();
      img.onload = function () {
        crop.img = img;
        crop.zoom = 1;
        crop.ox = 0;
        crop.oy = 0;
        $('#crop-zoom').value = 1;
        $('#crop-modal').hidden = false;
        drawCrop();
      };
      img.onerror = function () {
        st.textContent = T('st-photo-fail');
        st.className = 'rb-status err';
      };
      img.src = crop.url;
    });
  }

  function cropGeometry() {
    var cv = $('#crop-canvas');
    var CW = cv.width, CH = cv.height;
    var img = crop.img;
    if (!img) return null;
    var base = Math.max(CW / img.width, CH / img.height);
    var s = base * crop.zoom;
    var dw = img.width * s, dh = img.height * s;
    var maxX = Math.max(0, (dw - CW) / 2);
    var maxY = Math.max(0, (dh - CH) / 2);
    crop.ox = Math.min(maxX, Math.max(-maxX, crop.ox));
    crop.oy = Math.min(maxY, Math.max(-maxY, crop.oy));
    return { CW: CW, CH: CH, dw: dw, dh: dh, dx: (CW - dw) / 2 + crop.ox, dy: (CH - dh) / 2 + crop.oy };
  }

  function drawCrop() {
    var g = cropGeometry();
    if (!g) return;
    var cv = $('#crop-canvas');
    var ctx = cv.getContext('2d');
    ctx.fillStyle = '#eef3f8';
    ctx.fillRect(0, 0, g.CW, g.CH);
    ctx.drawImage(crop.img, g.dx, g.dy, g.dw, g.dh);
  }

  function saveCrop() {
    var g = cropGeometry();
    if (!g) return;
    var out = document.createElement('canvas');
    out.width = 360;
    out.height = 480;
    var k = out.width / g.CW;
    var ctx = out.getContext('2d');
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, out.width, out.height);
    ctx.drawImage(crop.img, g.dx * k, g.dy * k, g.dw * k, g.dh * k);
    setPhoto(out.toDataURL('image/jpeg', 0.9));
    $('#crop-modal').hidden = true;
    changed();
    var st = $('#rb-photo-status');
    st.textContent = T('st-photo-ok');
    st.className = 'rb-status ok';
  }

  /* No photo means no box, no default avatar - the spot simply stays empty. */
  function setPhoto(dataUrl) {
    state.photo = M.photoSrc(dataUrl) ? dataUrl : '';
    var prev = $('#rb-photo-prev');
    prev.innerHTML = '';
    prev.hidden = !state.photo;
    if (state.photo) {
      var img = document.createElement('img');
      img.alt = 'Resume photo';
      img.src = state.photo;
      prev.appendChild(img);
    }
    $('#rb-photo-clear').hidden = !state.photo;
  }

  /* ------------------------------------------------------------------- init */

  function wire() {
    /* segmented controls */
    $('#rb-lang').addEventListener('click', function (e) {
      var b = e.target.closest('button[data-lang]');
      if (!b) return;
      setSeg('#rb-lang', 'lang', b.getAttribute('data-lang'));
      applyLang();
      changed();
    });
    $('#rb-accent').addEventListener('click', function (e) {
      var b = e.target.closest('button[data-accent]');
      if (!b) return;
      setSeg('#rb-accent', 'accent', b.getAttribute('data-accent'));
      changed();
    });

    /* rows */
    $('#edu-add').addEventListener('click', function () {
      var row = eduRow({});
      $('#edu-rows').appendChild(row);
      $$('[data-i18n]', row).forEach(function (el) { el.innerHTML = T(el.getAttribute('data-i18n')); });
      $$('[data-i18n-ph]', row).forEach(function (el) { el.placeholder = T(el.getAttribute('data-i18n-ph')); });
      changed();
    });
    $('#exp-add').addEventListener('click', function () {
      var row = expRow({});
      $('#exp-rows').appendChild(row);
      $$('[data-i18n]', row).forEach(function (el) { el.innerHTML = T(el.getAttribute('data-i18n')); });
      $$('[data-i18n-ph]', row).forEach(function (el) { el.placeholder = T(el.getAttribute('data-i18n-ph')); });
      changed();
    });
    $('#skill-add').addEventListener('click', function () {
      var row = skillRow('');
      $('#skill-rows').appendChild(row);
      $$('[data-i18n-ph]', row).forEach(function (el) { el.placeholder = T(el.getAttribute('data-i18n-ph')); });
      $$('[data-i18n]', row).forEach(function (el) { el.innerHTML = T(el.getAttribute('data-i18n')); });
      $('input', row).focus();
      changed();
    });
    $('#rb-form').addEventListener('click', function (e) {
      var del = e.target.closest('[data-del]');
      var delSkill = e.target.closest('[data-del-skill]');
      if (delSkill) {
        delSkill.closest('.rb-skill').remove();
        changed();
        return;
      }
      if (!del) return;
      var row = del.closest('.rb-row');
      if (row) row.remove();
      changed();
    });

    /* a field that was marked red goes back to normal as soon as it is fixed */
    $('#rb-form').addEventListener('input', function (e) {
      if (e.target.classList && e.target.classList.contains('is-invalid') && M.trim(e.target.value)) {
        e.target.classList.remove('is-invalid');
        setStatus('');
      }
    });

    /* the marks fields redraw their own percentage as they are typed */
    $('#edu-rows').addEventListener('input', function (e) {
      var row = e.target.closest('.rb-row');
      if (row) syncEduRow(row);
    });
    $('#edu-rows').addEventListener('change', function (e) {
      var row = e.target.closest('.rb-row');
      if (row) syncEduRow(row);
    });

    /* typing anywhere in the form redraws the sheet */
    $('#rb-form').addEventListener('input', changed);
    $('#rb-form').addEventListener('change', changed);

    /* photo */
    $('#rb-photo-pick').addEventListener('click', function () { $('#rb-photo-file').click(); });
    $('#rb-photo-file').addEventListener('change', function (e) {
      var f = e.target.files && e.target.files[0];
      e.target.value = '';
      if (f) openCropper(f);
    });
    $('#rb-photo-clear').addEventListener('click', function () {
      setPhoto('');
      changed();
    });

    /* cropper */
    var cv = $('#crop-canvas');
    $('#crop-zoom').addEventListener('input', function (e) {
      crop.zoom = parseFloat(e.target.value) || 1;
      drawCrop();
    });
    cv.addEventListener('pointerdown', function (e) {
      crop.drag = { x: e.clientX, y: e.clientY, ox: crop.ox, oy: crop.oy };
      cv.setPointerCapture(e.pointerId);
    });
    cv.addEventListener('pointermove', function (e) {
      if (!crop.drag) return;
      var r = cv.getBoundingClientRect();
      var k = cv.width / r.width;
      crop.ox = crop.drag.ox + (e.clientX - crop.drag.x) * k;
      crop.oy = crop.drag.oy + (e.clientY - crop.drag.y) * k;
      drawCrop();
    });
    cv.addEventListener('pointerup', function () { crop.drag = null; });
    cv.addEventListener('pointercancel', function () { crop.drag = null; });
    $('#crop-save').addEventListener('click', saveCrop);
    $('#crop-cancel').addEventListener('click', function () { $('#crop-modal').hidden = true; });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && !$('#crop-modal').hidden) $('#crop-modal').hidden = true;
    });

    /* print */
    $('#rb-pdf').addEventListener('click', doPrint);
    $('#rb-print').addEventListener('click', doPrint);
    $('#rb-bar-pdf').addEventListener('click', doPrint);
    window.addEventListener('beforeprint', preparePrint);

    /* zoom */
    $('#rb-zoom').addEventListener('click', function (e) {
      state.wide = !state.wide;
      e.target.classList.toggle('is-on', state.wide);
      e.target.textContent = state.wide ? T('zoom-fit') : T('zoom');
      stageEl.classList.toggle('is-wide', state.wide);
      scalePages();
    });

    /* reset */
    $('#rb-reset').addEventListener('click', function () {
      if (!window.confirm(T('st-confirm'))) return;
      try { localStorage.removeItem(DRAFT_KEY); } catch (e) { /* ignore */ }
      $('#rb-form').reset();
      $('#edu-rows').innerHTML = '';
      $('#edu-rows').appendChild(eduRow({}));
      $('#exp-rows').innerHTML = '';
      $('#skill-rows').innerHTML = '';
      $('#skill-rows').appendChild(skillRow(''));
      setPhoto('');
      setSeg('#rb-lang', 'lang', 'en');
      setSeg('#rb-accent', 'accent', 'navy');
      applyLang();
      setDefaults();
      setStatus(T('st-reset'), 'ok');
      render();
    });

    window.addEventListener('resize', scalePages);
  }

  function setDefaults() {
    var d = new Date();
    var iso = d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2);
    if (!$('#f-date').value) $('#f-date').value = iso;
  }

  function init() {
    pagesEl = $('#rb-pages');
    stageEl = $('#rb-stage');
    emptyEl = $('#rb-empty');
    countEl = $('#rb-count');
    printRoot = $('#rb-print-root');
    $('#yr').textContent = String(new Date().getFullYear());

    buildMeasurePage();
    wire();

    var draft = null;
    try { draft = JSON.parse(localStorage.getItem(DRAFT_KEY) || 'null'); } catch (e) { draft = null; }
    if (draft && typeof draft === 'object') {
      apply(draft);
      setStatus(T('st-draft'), 'ok');
    } else {
      $('#edu-rows').appendChild(eduRow({}));
      $('#skill-rows').appendChild(skillRow(''));
      setDefaults();
    }
    if (!$('#edu-rows').children.length) $('#edu-rows').appendChild(eduRow({}));
    if (!$('#skill-rows').children.length) $('#skill-rows').appendChild(skillRow(''));

    applyLang();
    if (draft && typeof draft === 'object') setStatus(T('st-draft'), 'ok');

    render();
    if (document.fonts && document.fonts.ready) {
      document.fonts.ready.then(function () { render(); });
    }
    setTimeout(function () { if (!state.wide) scalePages(); }, 300);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
