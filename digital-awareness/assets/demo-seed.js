/* DEMO BUILD — ek namoona praman-patra browser me daal deta hai, taaki verify page
   turant chalta dikhe. Koi registry file deploy nahi hoti; asli site par ye file
   shamil nahi hoti. */
(function () {
  try {
    if (localStorage.getItem('prayagi.demoSeeded')) return;
    var cur = JSON.parse(localStorage.getItem('prayagi.certs') || '[]');
    if (!cur.some(function (c) { return c && c.id === 'PSSC-2026-0001'; })) {
      cur.push({ id: 'PSSC-2026-0001', issueDate: '1 दिसंबर 2026',
                 name: 'डेमो प्रतिभागी (नमूना)', fatherName: 'डेमो',
                 mobile: '9000000000', score: 88, total: 100, percent: 88,
                 grade: 'बहुत अच्छा', remark: 'बहुत अच्छा — उत्तीर्ण', demo: true });
      localStorage.setItem('prayagi.certs', JSON.stringify(cur));
    }
    localStorage.setItem('prayagi.demoSeeded', '1');
  } catch (e) {}
})();
