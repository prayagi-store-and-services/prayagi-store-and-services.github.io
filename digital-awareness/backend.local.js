/* =====================================================================
   PREVIEW-ONLY BACKEND STUB  —  DEPLOY NA KAREIN
   ---------------------------------------------------------------------
   Yeh file sirf local preview (demo) ke liye hai. Isme poora answer key hai aur
   scoring bhi yahin hoti hai — LIVE-BLOCKER: live se pehle backend 'supabase'
   (answers + scoring server par). Ise production me kabhi ship nahi karna.

   Production me isi file ki jagah asli backend adapter aayega (Supabase
   edge function ya koi bhi API). Contract wahi rahega:

     Backend.startAttempt(candidate)      -> attempt {id, deadlineAt, questions[]}
     Backend.getAttempt()                 -> saved attempt ya null
     Backend.saveAnswers(id, payload)     -> void
     Backend.finishAttempt(id, payload)   -> result {score, total, percent, pass,
                                                     grade, remark, certId, issueDate,
                                                     review:[{no,topic,text,chosenKey,
                                                     chosenText,correctKey,correctText,
                                                     isCorrect,explanation}]}

   Browser ko sirf sawaal ka text + option keys milte hain (correct index
   kabhi nahi). Scoring yahin, "server" ki taraf hoti hai.
   ===================================================================== */
window.Backend = (function () {
  const CFG0 = window.BACKEND_CONFIG || {};
  const DURATION_SEC = (CFG0.examMinutes || 90) * 60;
  const PICK = 100;                      /* poora bank hi paper hai */
  const ATTEMPTS_KEY = 'prayagi.attempts';   /* ek se zyada attempt (multi-tab) ke liye id-wise */
  const CERT_KEY = 'prayagi.certs';
  const KEY = {"meta": {"note": "Server-only. Kabhi browser ko na bhejein."}, "keys": {"Q001": {"correct": "Q001-c", "explanation": "पैसे प्राप्त करने के लिए UPI PIN नहीं डालना पड़ता। PIN डालना भुगतान को अधिकृत कर सकता है।", "level": 2}, "Q002": {"correct": "Q002-b", "explanation": "UPI PIN गोपनीय है; इसे किसी व्यक्ति के साथ साझा न करें।", "level": 1}, "Q003": {"correct": "Q003-a", "explanation": "UPI PIN भुगतान को अधिकृत करने के लिए होता है।", "level": 3}, "Q004": {"correct": "Q004-b", "explanation": "PIN डालना प्रायः भुगतान को अधिकृत करता है; स्क्रीन पर विवरण ध्यान से पढ़ें।", "level": 4}, "Q005": {"correct": "Q005-b", "explanation": "ट्रांजैक्शन विवरण सुरक्षित रखकर बैंक और UPI ऐप में शिकायत करें।", "level": 2}, "Q006": {"correct": "Q006-a", "explanation": "Transaction ID, समय, रकम और शिकायत संदर्भ संभालकर रखें।", "level": 3}, "Q007": {"correct": "Q007-c", "explanation": "रिफंड के नाम पर OTP या PIN साझा न करें।", "level": 1}, "Q008": {"correct": "Q008-b", "explanation": "Pending भुगतान की स्थिति पहले जाँचें; जल्दबाजी में दोबारा भुगतान न करें।", "level": 4}, "Q009": {"correct": "Q009-c", "explanation": "QR से भुगतान करने से पहले प्राप्तकर्ता और राशि जाँचें।", "level": 2}, "Q010": {"correct": "Q010-a", "explanation": "भुगतान की पुष्टि से पहले प्राप्तकर्ता और रकम ध्यान से जाँचें।", "level": 3}, "Q011": {"correct": "Q011-c", "explanation": "QR स्कैन और PIN डालना भुगतान शुरू कर सकता है; अनुरोध सत्यापित करें।", "level": 1}, "Q012": {"correct": "Q012-b", "explanation": "केवल अपना सत्यापित व्यापारी QR इस्तेमाल करें।", "level": 4}, "Q013": {"correct": "Q013-b", "explanation": "अपने बैंक खाते या UPI ऐप में वास्तविक क्रेडिट की पुष्टि करें।", "level": 2}, "Q014": {"correct": "Q014-b", "explanation": "अपने खाते में वास्तविक क्रेडिट देखना अधिक भरोसेमंद है।", "level": 3}, "Q015": {"correct": "Q015-b", "explanation": "Screenshot बदला जा सकता है; वास्तविक ट्रांजैक्शन अपने ऐप में जाँचें।", "level": 4}, "Q016": {"correct": "Q016-b", "explanation": "अपने खाते और आधिकारिक ऐप में ट्रांजैक्शन स्थिति देखें।", "level": 1}, "Q017": {"correct": "Q017-b", "explanation": "Collect Request स्वीकार कर PIN डालने पर रकम डेबिट हो सकती है।", "level": 3}, "Q018": {"correct": "Q018-b", "explanation": "अनजान अनुरोध को बिना सत्यापन स्वीकार न करें।", "level": 1}, "Q019": {"correct": "Q019-a", "explanation": "प्राप्तकर्ता और राशि जाँचकर ही भुगतान अधिकृत करें।", "level": 2}, "Q020": {"correct": "Q020-b", "explanation": "पैसे प्राप्त करने के लिए PIN बताने की आवश्यकता नहीं होती।", "level": 4}, "Q021": {"correct": "Q021-c", "explanation": "OTP गोपनीय रखें और किसी व्यक्ति को न बताएँ।", "level": 1}, "Q022": {"correct": "Q022-b", "explanation": "कॉलर की पहचान पर भरोसा न करें; OTP साझा न करें।", "level": 2}, "Q023": {"correct": "Q023-b", "explanation": "अनुरोध न किया हो तो OTP साझा न करें; खाते की सुरक्षा जाँचें।", "level": 3}, "Q024": {"correct": "Q024-a", "explanation": "OTP एक बार के सत्यापन के लिए होता है और गोपनीय रखा जाना चाहिए।", "level": 4}, "Q025": {"correct": "Q025-c", "explanation": "1930 वित्तीय साइबर धोखाधड़ी की रिपोर्टिंग के लिए राष्ट्रीय हेल्पलाइन है।", "level": 1}, "Q026": {"correct": "Q026-b", "explanation": "जल्दी रिपोर्ट करने से कार्रवाई की संभावना बेहतर हो सकती है।", "level": 2}, "Q027": {"correct": "Q027-b", "explanation": "1930 राष्ट्रीय साइबर वित्तीय धोखाधड़ी हेल्पलाइन है।", "level": 3}, "Q028": {"correct": "Q028-a", "explanation": "संदेश, नंबर, ट्रांजैक्शन ID और स्क्रीन रिकॉर्ड जैसे उपलब्ध प्रमाण सुरक्षित रखें।", "level": 4}, "Q029": {"correct": "Q029-a", "explanation": "राष्ट्रीय साइबर अपराध रिपोर्टिंग पोर्टल cybercrime.gov.in है।", "level": 1}, "Q030": {"correct": "Q030-b", "explanation": "साइबर अपराध की शिकायत आधिकारिक पोर्टल पर दर्ज की जा सकती है।", "level": 2}, "Q031": {"correct": "Q031-a", "explanation": "आधिकारिक सरकारी पोर्टल का सही डोमेन सत्यापित करें।", "level": 3}, "Q032": {"correct": "Q032-a", "explanation": "संवेदनशील जानकारी केवल सत्यापित आधिकारिक वेबसाइट पर दें।", "level": 4}, "Q033": {"correct": "Q033-c", "explanation": "अनजान व्यक्ति को स्क्रीन या डिवाइस का नियंत्रण न दें।", "level": 1}, "Q034": {"correct": "Q034-b", "explanation": "रिमोट एक्सेस से संवेदनशील जानकारी उजागर हो सकती है।", "level": 2}, "Q035": {"correct": "Q035-b", "explanation": "बैंक के आधिकारिक सहायता चैनल से ही संपर्क करें।", "level": 3}, "Q036": {"correct": "Q036-b", "explanation": "अनजान व्यक्ति को डिवाइस का रिमोट नियंत्रण न दें।", "level": 4}, "Q037": {"correct": "Q037-b", "explanation": "अनजान लिंक से बचें और बैंक की आधिकारिक ऐप/वेबसाइट से जाँचें।", "level": 1}, "Q038": {"correct": "Q038-b", "explanation": "धमकी या जल्दबाजी पैदा करने वाले संदेशों से सावधान रहें।", "level": 2}, "Q039": {"correct": "Q039-b", "explanation": "ऐप केवल आधिकारिक और भरोसेमंद स्रोत से इंस्टॉल करें।", "level": 3}, "Q040": {"correct": "Q040-b", "explanation": "बैंक के सत्यापित आधिकारिक चैनल इस्तेमाल करें।", "level": 4}, "Q041": {"correct": "Q041-c", "explanation": "आधार OTP स्वयं अधिकृत प्रक्रिया में दर्ज करें; किसी को न बताएँ।", "level": 1}, "Q042": {"correct": "Q042-b", "explanation": "अनजान कॉलर को OTP साझा न करें।", "level": 2}, "Q043": {"correct": "Q043-b", "explanation": "अनुरोध न किए गए OTP को गोपनीय रखें और संदिग्ध गतिविधि जाँचें।", "level": 3}, "Q044": {"correct": "Q044-a", "explanation": "केवल आवश्यक जानकारी विश्वसनीय और अधिकृत माध्यम से साझा करें।", "level": 4}, "Q045": {"correct": "Q045-b", "explanation": "Masked Aadhaar में शुरुआती आठ अंक छिपे रहते हैं और अंतिम चार अंक दिखते हैं।", "level": 1}, "Q046": {"correct": "Q046-b", "explanation": "यह आधार संख्या के कुछ अंकों को छिपाकर गोपनीयता बढ़ाने में मदद करता है।", "level": 2}, "Q047": {"correct": "Q047-b", "explanation": "Masked Aadhaar में अंतिम चार अंक दिखाई देते हैं।", "level": 3}, "Q048": {"correct": "Q048-b", "explanation": "जहाँ संस्था स्वीकार करे, Masked Aadhaar कम जानकारी उजागर करता है।", "level": 4}, "Q049": {"correct": "Q049-b", "explanation": "DigiLocker डिजिटल दस्तावेज प्राप्त, संग्रहित और साझा करने में मदद करता है।", "level": 1}, "Q050": {"correct": "Q050-a", "explanation": "DigiLocker डिजिटल दस्तावेजों के लिए सरकारी डिजिटल प्लेटफॉर्म है।", "level": 2}, "Q051": {"correct": "Q051-b", "explanation": "खाते के लॉगिन और OTP की गोपनीयता बनाए रखें।", "level": 3}, "Q052": {"correct": "Q052-a", "explanation": "DigiLocker डिजिटल दस्तावेजों तक पहुँच देता है।", "level": 4}, "Q053": {"correct": "Q053-b", "explanation": "Issuer/source और उपलब्ध QR या डिजिटल सत्यापन जाँचें।", "level": 2}, "Q054": {"correct": "Q054-b", "explanation": "प्रामाणिकता के लिए आधिकारिक स्रोत या सत्यापन आवश्यक है।", "level": 1}, "Q055": {"correct": "Q055-b", "explanation": "QR को विश्वसनीय आधिकारिक सत्यापन माध्यम से जाँचें।", "level": 3}, "Q056": {"correct": "Q056-a", "explanation": "Issuer से दस्तावेज के स्रोत और प्रामाणिकता की जाँच में मदद मिलती है।", "level": 4}, "Q057": {"correct": "Q057-b", "explanation": "Biometric Lock अनधिकृत बायोमेट्रिक प्रमाणीकरण को रोकने में मदद करता है।", "level": 1}, "Q058": {"correct": "Q058-a", "explanation": "आधार की Biometric Lock सुविधा बायोमेट्रिक उपयोग को नियंत्रित करती है।", "level": 2}, "Q059": {"correct": "Q059-b", "explanation": "यह आधार बायोमेट्रिक प्रमाणीकरण को अनधिकृत उपयोग से बचाने में मदद करता है।", "level": 3}, "Q060": {"correct": "Q060-a", "explanation": "आधार सेवाओं के लिए UIDAI के आधिकारिक माध्यम अपनाएँ।", "level": 4}, "Q061": {"correct": "Q061-c", "explanation": "लंबा और हर खाते के लिए अलग पासवर्ड रखें।", "level": 2}, "Q062": {"correct": "Q062-b", "explanation": "हर सेवा के लिए अलग पासवर्ड रखें।", "level": 3}, "Q063": {"correct": "Q063-b", "explanation": "बहुत सामान्य और आसानी से अनुमानित पासवर्ड कमजोर होते हैं।", "level": 1}, "Q064": {"correct": "Q064-b", "explanation": "विश्वसनीय Password Manager अनूठे पासवर्ड सँभालने में मदद कर सकता है।", "level": 4}, "Q065": {"correct": "Q065-b", "explanation": "2FA पासवर्ड के अलावा अतिरिक्त सत्यापन जोड़ता है।", "level": 1}, "Q066": {"correct": "Q066-a", "explanation": "अतिरिक्त सत्यापन से खाते की सुरक्षा बढ़ सकती है।", "level": 2}, "Q067": {"correct": "Q067-a", "explanation": "2FA खाते में सुरक्षा की अतिरिक्त परत जोड़ता है।", "level": 3}, "Q068": {"correct": "Q068-a", "explanation": "दूसरा चरण authenticator code, security key या अन्य समर्थित विधि हो सकता है।", "level": 4}, "Q069": {"correct": "Q069-b", "explanation": "संवेदनशील बैंकिंग के लिए भरोसेमंद नेटवर्क उपयोग करें।", "level": 2}, "Q070": {"correct": "Q070-b", "explanation": "सार्वजनिक नेटवर्क पर संवेदनशील लेनदेन से बचें।", "level": 3}, "Q071": {"correct": "Q071-a", "explanation": "खुले या नकली नेटवर्क पर डेटा जोखिम में पड़ सकता है।", "level": 4}, "Q072": {"correct": "Q072-b", "explanation": "नेटवर्क की विश्वसनीयता जाँचें और संवेदनशील गतिविधि सुरक्षित नेटवर्क पर करें।", "level": 1}, "Q073": {"correct": "Q073-b", "explanation": "सुरक्षा अपडेट ज्ञात कमजोरियों को ठीक करते हैं।", "level": 1}, "Q074": {"correct": "Q074-a", "explanation": "अपडेट डिवाइस की आधिकारिक सेटिंग या निर्माता के स्रोत से लें।", "level": 2}, "Q075": {"correct": "Q075-a", "explanation": "पुराने ऐप में ज्ञात सुरक्षा कमजोरियाँ रह सकती हैं।", "level": 3}, "Q076": {"correct": "Q076-a", "explanation": "बैकअप और स्थिर परिस्थिति अपडेट प्रक्रिया को सुरक्षित बनाते हैं।", "level": 4}, "Q077": {"correct": "Q077-b", "explanation": "ऐप को केवल आवश्यक अनुमतियाँ दें।", "level": 2}, "Q078": {"correct": "Q078-a", "explanation": "अनावश्यक अनुमतियाँ गोपनीयता जोखिम बढ़ा सकती हैं।", "level": 3}, "Q079": {"correct": "Q079-b", "explanation": "टॉर्च ऐप के लिए Contacts सामान्यतः जरूरी नहीं होते।", "level": 1}, "Q080": {"correct": "Q080-a", "explanation": "डिवाइस की सेटिंग में ऐप अनुमतियाँ देखी और बदली जा सकती हैं।", "level": 4}, "Q081": {"correct": "Q081-b", "explanation": "निजी दस्तावेज सार्वजनिक करने से पहचान/वित्तीय जानकारी का दुरुपयोग हो सकता है।", "level": 1}, "Q082": {"correct": "Q082-a", "explanation": "स्थान साझा करने से निजता और सुरक्षा प्रभावित हो सकती है।", "level": 2}, "Q083": {"correct": "Q083-b", "explanation": "केवल आवश्यक जानकारी विश्वसनीय और अधिकृत व्यक्ति/संस्था को दें।", "level": 3}, "Q084": {"correct": "Q084-a", "explanation": "Privacy Settings से दर्शकों और जानकारी की दृश्यता नियंत्रित की जा सकती है।", "level": 4}, "Q085": {"correct": "Q085-b", "explanation": "बिना पुष्टि संदेश आगे न भेजें।", "level": 1}, "Q086": {"correct": "Q086-b", "explanation": "कई विश्वसनीय स्रोतों से तथ्य जाँचें।", "level": 2}, "Q087": {"correct": "Q087-b", "explanation": "तस्वीर का स्रोत, तारीख और संदर्भ सत्यापित करें।", "level": 3}, "Q088": {"correct": "Q088-b", "explanation": "गलत सूचना फैलने से रोकने के लिए पहले पुष्टि करें।", "level": 4}, "Q089": {"correct": "Q089-b", "explanation": "मित्र से अलग माध्यम पर पुष्टि करें और नकली प्रोफाइल रिपोर्ट करें।", "level": 3}, "Q090": {"correct": "Q090-b", "explanation": "दूसरे भरोसेमंद माध्यम से पहचान सत्यापित करें।", "level": 4}, "Q091": {"correct": "Q091-b", "explanation": "नकली अकाउंट रिपोर्ट करें और आवश्यक प्रमाण सुरक्षित रखें।", "level": 2}, "Q092": {"correct": "Q092-a", "explanation": "Impersonation में कोई व्यक्ति दूसरे की पहचान का झूठा उपयोग करता है।", "level": 1}, "Q093": {"correct": "Q093-b", "explanation": "संदेश/प्रमाण सुरक्षित रखें और प्लेटफॉर्म या सक्षम प्राधिकारी से मदद लें।", "level": 1}, "Q094": {"correct": "Q094-a", "explanation": "संदेश, तारीख और अकाउंट विवरण शिकायत में उपयोगी हो सकते हैं।", "level": 2}, "Q095": {"correct": "Q095-b", "explanation": "उत्पीड़क को निजी जानकारी न दें; रिपोर्ट और सहायता लें।", "level": 3}, "Q096": {"correct": "Q096-b", "explanation": "प्रमाण सुरक्षित रखें और उचित रिपोर्टिंग चैनल अपनाएँ।", "level": 4}, "Q097": {"correct": "Q097-b", "explanation": "संदिग्ध लिंक न खोलें; बैंक के आधिकारिक चैनल से जाँचें।", "level": 1}, "Q098": {"correct": "Q098-a", "explanation": "Phishing में नकली संदेश/वेबसाइट से पासवर्ड या वित्तीय जानकारी लेने की कोशिश होती है।", "level": 2}, "Q099": {"correct": "Q099-a", "explanation": "नकली साइट लोगो की नकल कर सकती है; डोमेन और स्रोत सत्यापित करें।", "level": 3}, "Q100": {"correct": "Q100-b", "explanation": "पासवर्ड तुरंत बदलें, अन्यत्र भी इस्तेमाल हुआ हो तो वहाँ भी बदलें और खाते की सुरक्षा जाँचें।", "level": 4}}};
  /* level (kathinai 1-4) server side hi rehta hai — public bank me nahi jata */
  const LEVELS = {"Q001": 2, "Q002": 1, "Q003": 3, "Q004": 4, "Q005": 2, "Q006": 3, "Q007": 1, "Q008": 4, "Q009": 2, "Q010": 3, "Q011": 1, "Q012": 4, "Q013": 2, "Q014": 3, "Q015": 4, "Q016": 1, "Q017": 3, "Q018": 1, "Q019": 2, "Q020": 4, "Q021": 1, "Q022": 2, "Q023": 3, "Q024": 4, "Q025": 1, "Q026": 2, "Q027": 3, "Q028": 4, "Q029": 1, "Q030": 2, "Q031": 3, "Q032": 4, "Q033": 1, "Q034": 2, "Q035": 3, "Q036": 4, "Q037": 1, "Q038": 2, "Q039": 3, "Q040": 4, "Q041": 1, "Q042": 2, "Q043": 3, "Q044": 4, "Q045": 1, "Q046": 2, "Q047": 3, "Q048": 4, "Q049": 1, "Q050": 2, "Q051": 3, "Q052": 4, "Q053": 2, "Q054": 1, "Q055": 3, "Q056": 4, "Q057": 1, "Q058": 2, "Q059": 3, "Q060": 4, "Q061": 2, "Q062": 3, "Q063": 1, "Q064": 4, "Q065": 1, "Q066": 2, "Q067": 3, "Q068": 4, "Q069": 2, "Q070": 3, "Q071": 4, "Q072": 1, "Q073": 1, "Q074": 2, "Q075": 3, "Q076": 4, "Q077": 2, "Q078": 3, "Q079": 1, "Q080": 4, "Q081": 1, "Q082": 2, "Q083": 3, "Q084": 4, "Q085": 1, "Q086": 2, "Q087": 3, "Q088": 4, "Q089": 3, "Q090": 4, "Q091": 2, "Q092": 1, "Q093": 1, "Q094": 2, "Q095": 3, "Q096": 4, "Q097": 1, "Q098": 2, "Q099": 3, "Q100": 4};

  /* marks + pass config me (backend.config.js) — ek hi jagah */
  const MARKS = (window.BACKEND_CONFIG && window.BACKEND_CONFIG.marksPerQuestion) || 4;
  const PASS_MARKS = (window.BACKEND_CONFIG && window.BACKEND_CONFIG.passMarks) || 50;

  /* grade ab marks par (kul 100): 92+ utkrisht, 80+ bahut achha, 64+ achha, 52+ santoshjanak */
  const gradeFor = (marks) => {
    if (marks >= 92) return 'उत्कृष्ट';
    if (marks >= 80) return 'बहुत अच्छा';
    if (marks >= 64) return 'अच्छा';
    if (marks >= 52) return 'संतोषजनक';
    return 'अनुत्तीर्ण';
  };

  /* Paper (Deepak, 27 Dec 18:22): poora bank — 100 sawaal, koi draw nahi.
     Topic ke hisab se seedha order (har topic ke 4 level ek saath). */
  function buildPaper(bankQs) {
    const order = {};
    const list = bankQs.slice().sort((x, y) => {
      const tx = x.topic || '', ty = y.topic || '';
      if (tx !== ty) return tx < ty ? -1 : 1;
      return (LEVELS[x.id] || 1) - (LEVELS[y.id] || 1);
    });
    list.forEach((q) => { if (!order[q.topic]) order[q.topic] = 0; });
    return list;
  }

  function shuffle(a) {
    for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
    return a;
  }

  async function bank() {
    if (window.__BANK_CACHE) return window.__BANK_CACHE;
    try {
      const r = await fetch('questions.json', { cache: 'no-store' });
      if (r.ok) { window.__BANK_CACHE = await r.json(); return window.__BANK_CACHE; }
    } catch (e) {}
    if (window.QUESTIONS) { window.__BANK_CACHE = window.QUESTIONS; return window.__BANK_CACHE; }
    throw new Error('question bank load nahi hua');
  }

  function readAll() { try { return JSON.parse(localStorage.getItem(ATTEMPTS_KEY) || '{}'); } catch (e) { return {}; } }
  function writeAll(o) { try { localStorage.setItem(ATTEMPTS_KEY, JSON.stringify(o)); } catch (e) {} }
  function readAttempt(id) {
    const all = readAll();
    if (id) return all[id] || null;
    const ids = Object.keys(all);
    if (!ids.length) return null;
    ids.sort((x, y) => (all[y].startedAt || 0) - (all[x].startedAt || 0));
    return all[ids[0]];
  }
  function writeAttempt(a) {
    const all = readAll();
    all[a.id] = a;
    const ids = Object.keys(all);
    if (ids.length > 5) {
      ids.sort((x, y) => (all[y].startedAt || 0) - (all[x].startedAt || 0));
      ids.slice(5).forEach((k) => { delete all[k]; });
    }
    writeAll(all);
  }
  function clearAttempt(id) {
    const all = readAll();
    if (id) delete all[id];
    writeAll(all);
  }

  /* ================= maanav satyapan (exam se pehle) =================
     Har exam se pehle ek chhota challenge: server banata hai, session se bandha,
     ek hi baar chalta hai, 5 minute me expire. Turnstile key milne par yahi
     jagah Turnstile se badli ja sakti hai (config: humanCheck.mode). */
  const HUMAN_KEY = 'prayagi.human';
  const DQ_KEY = 'prayagi.dq';            /* niyam todne par mobile block */
  const MAX_VIOLATIONS = 3;

  function issueHumanCheck() {
    const a = 2 + Math.floor(Math.random() * 8);
    const b = 1 + Math.floor(Math.random() * 9);
    const add = Math.random() < 0.5;
    const hi = Math.max(a, b), lo = Math.min(a, b);
    const question = add ? (a + ' + ' + b + ' = ?') : (hi + ' − ' + lo + ' = ?');
    const answer = String(add ? a + b : hi - lo);
    const rec = { id: 'hc-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
                  question: question, answer: answer,
                  expiresAt: Date.now() + 5 * 60 * 1000, used: false };
    writeJson(HUMAN_KEY, rec);
    return { id: rec.id, question: question, expiresAt: rec.expiresAt };
  }

  function verifyHumanCheck(id, answer) {
    const rec = readJson(HUMAN_KEY, null);
    if (!rec || rec.id !== id) return { ok: false, error: 'expired' };
    if (rec.used) return { ok: false, error: 'used' };
    if (Date.now() > rec.expiresAt) return { ok: false, error: 'expired' };
    if (String(answer == null ? '' : answer).trim() !== rec.answer) return { ok: false, error: 'wrong' };
    rec.used = true;
    rec.token = 'tok-' + Math.random().toString(36).slice(2, 12);
    writeJson(HUMAN_KEY, rec);
    return { ok: true, token: rec.token };
  }

  /* sirf preview demo ke liye: challenge khud solve karke token deta hai */
  function demoHumanToken() {
    const c = issueHumanCheck();
    const rec = readJson(HUMAN_KEY, null);
    const r = verifyHumanCheck(c.id, rec ? rec.answer : '');
    return r.token;
  }

  function humanTokenOk(token) {
    const rec = readJson(HUMAN_KEY, null);
    return !!(rec && rec.used && rec.token && token && rec.token === token);
  }

  /* niyam todne par block — mobile number par */
  function isBlocked(mobile) {
    const m = normMobile(mobile);
    if (!m) return null;
    const dq = readJson(DQ_KEY, {});
    return dq[m] || null;
  }

  /* ================= site live control =================
     DEMO (default): badge dikhta hai, exam band.
     LIVE: badge hat jata hai, dates lagoo. Ek baar live = permanent.
     LIVE-BLOCKER: preview me ye localStorage me hai; live par Supabase
     app_config.live se aata hai (site_state / go_live RPC). */
  const LIVE_KEY = 'prayagi.live';
  const LAUNCH_AT = (window.BACKEND_CONFIG && window.BACKEND_CONFIG.launchAt) || '2027-01-01T00:00:00+05:30';

  function siteState() {
    const rec = readJson(LIVE_KEY, { live: false, at: null });
    let live = !!rec.live;
    const launchMs = Date.parse(LAUNCH_AT);
    if (!live && Number.isFinite(launchMs) && Date.now() >= launchMs) {
      live = true;
      writeJson(LIVE_KEY, { live: true, at: launchMs, auto: true });
      return { live: true, liveAt: launchMs, launchAt: LAUNCH_AT, demo: false, auto: true };
    }
    return { live: live, liveAt: rec.at || null, launchAt: LAUNCH_AT, demo: !live, auto: !!rec.auto };
  }

  /* ek baar live = permanent: dobara demo nahi */
  function goLive(confirmed) {
    if (!confirmed) return { error: 'confirm_required' };
    const st = siteState();
    if (st.live) return { already: true, live: true, liveAt: st.liveAt };
    writeJson(LIVE_KEY, { live: true, at: Date.now(), by: 'staff' });
    return { ok: true, live: true, liveAt: Date.now() };
  }

  /* staff: block hatane ka rasta (reason + log ke saath) */
  const UNBLOCK_LOG_KEY = 'prayagi.unblockLog';
  function listBlocked() {
    const dq = readJson(DQ_KEY, {});
    return Object.keys(dq).map((m) => ({ mobile: m, at: dq[m].at || null, attemptId: dq[m].attemptId || null }))
      .sort((x, y) => (y.at || 0) - (x.at || 0));
  }
  function unblockCandidate(mobile, reason, by) {
    const m = normMobile(mobile);
    if (m.length !== 10) return { error: 'mobile_invalid' };
    const dq = readJson(DQ_KEY, {});
    if (!dq[m]) return { error: 'not_blocked' };
    delete dq[m];
    writeJson(DQ_KEY, dq);
    const log = readJson(UNBLOCK_LOG_KEY, []);
    log.unshift({ mobile: m, reason: String(reason || '').slice(0, 300), by: String(by || 'staff'), at: Date.now() });
    writeJson(UNBLOCK_LOG_KEY, log.slice(0, 200));
    return { ok: true, mobile: m };
  }
  function unblockLog() { return readJson(UNBLOCK_LOG_KEY, []); }

  /* naya tab / app switch — ginti attempt record me rehti hai, refresh se reset nahi */
  function addViolation(id) {
    const a = readAttempt(id);
    if (!a || a.id !== id) return { error: 'attempt_not_found' };
    if (a.finished) return { error: 'already_finished' };
    a.violations = (a.violations || 0) + 1;
    const out = { count: a.violations, limit: MAX_VIOLATIONS, disqualified: false };
    if (a.violations >= MAX_VIOLATIONS) {
      a.finished = true; a.disqualified = true; a.finishedAt = Date.now();
      a.result = { disqualified: true, score: 0, total: 100, percent: 0, pass: false,
                   correct: 0, questionCount: (a.questions || []).length,
                   grade: 'अनुत्तीर्ण', remark: 'अनुत्तीर्ण — परीक्षा नियम तोड़े गए',
                   certId: null, issueDate: null, review: [], topicSummary: [] };
      const mob = normMobile((a.candidate && a.candidate.mobile) || me() || '');
      if (mob) { const dq = readJson(DQ_KEY, {}); dq[mob] = { at: Date.now(), attemptId: id }; writeJson(DQ_KEY, dq); }
      out.disqualified = true;
      out.result = a.result;
    }
    writeAttempt(a);
    return out;
  }

  async function startAttempt(candidate, humanToken) {
    /* exam access: registration, learning window, retake lock, block */
    const access = examAccess();
    if (!access.allowed) {
      return Object.assign({ error: 'exam_locked' }, access);
    }
    /* maanav satyapan ke bina paper nahi khulta */
    if (!humanTokenOk(humanToken)) {
      return { error: 'human_check_required' };
    }
    const b = await bank();
    /* poora bank: 100 sawaal, 1 mark each */
    const pick = buildPaper(b.questions || b.sets);
    const questions = pick.map((q) => ({
      setId: q.id, no: q.no, topic: q.topic, level: LEVELS[q.id] || null,
      text: q.question, textEn: q.questionEn || q.question,
      options: shuffle(q.options.slice()).map((o) => ({
        key: o.key, text: o.text, textEn: o.textEn || o.text
      }))
    }));
    questions.forEach((q, i) => { q.no = i + 1; });

    const now = Date.now();
    const attempt = {
      id: 'att-' + now.toString(36) + '-' + Math.random().toString(36).slice(2, 7),
      candidate, questions,
      startedAt: now,
      serverNow: now,
      deadlineAt: now + DURATION_SEC * 1000,
      answers: {}, locked: {}, seen: {}, marked: {}, index: 0, finished: false
    };
    writeAttempt(attempt);
    try { localStorage.removeItem(HUMAN_KEY); } catch (e) {}
    return attempt;
  }

  function getAttempt() {
    const a = readAttempt();
    if (!a || a.finished) return null;
    a.serverNow = Date.now();
    return a;
  }

  function saveAnswers(id, payload) {
    const a = readAttempt(id);
    if (!a || a.id !== id) return { error: 'attempt_not_found' };
    /* deadline ke baad kuch save nahi hota — server ki ghadi se */
    if (Date.now() > a.deadlineAt) return { error: 'too_late' };
    ['answers', 'locked', 'seen', 'marked', 'index'].forEach((k) => {
      if (payload && payload[k] !== undefined) a[k] = payload[k];
    });
    writeAttempt(a);
    return { saved: true };
  }

  const HIST_KEY = 'prayagi.history';
  const MAX_ATTEMPTS = (window.BACKEND_CONFIG && Number(window.BACKEND_CONFIG.maxAttempts)) || 2;

  function readCerts() { try { return JSON.parse(localStorage.getItem(CERT_KEY) || '[]'); } catch (e) { return []; } }
  function saveCert(c) { const l = readCerts(); l.push(c); try { localStorage.setItem(CERT_KEY, JSON.stringify(l)); } catch (e) {} }
  function readHistory() { return readJson(HIST_KEY, []); }
  function pushHistory(h) { const l = readHistory(); l.push(h); writeJson(HIST_KEY, l); }

  /* certificate: login ke baad, mobile se (registration ID wala login) */
  function certificateFor(mobile) {
    const m = normMobile(mobile);
    const list = readCerts().filter((c) => normMobile(c.mobile) === m);
    return list.length ? list[list.length - 1] : null;
  }

  /* 6 ank ka unique login ID (collision par dobara) */
  function newLoginId() {
    const used = new Set(Object.values(regs()).map((r) => String(r.loginId || '')));
    for (let i = 0; i < 200; i++) {
      const id = String(100000 + Math.floor(Math.random() * 900000));
      if (!used.has(id)) return id;
    }
    return String(Date.now()).slice(-6);
  }

  /* seva ki do tareekhein (din poora chalta hai, agle din 00:00 IST se band).
     Verify page aur certificate download par koi date gate nahi. */
  const REG_END = (window.BACKEND_CONFIG && window.BACKEND_CONFIG.registrationEndDate) || '2027-03-29';
  const EXAM_END = (window.BACKEND_CONFIG && window.BACKEND_CONFIG.examEndDate) || '2027-03-31';
  const REG_END_MS = new Date(REG_END + 'T23:59:59.999+05:30').getTime();
  const EXAM_END_MS = new Date(EXAM_END + 'T23:59:59.999+05:30').getTime();

  /* learning adhoori rehne par registration ke kitne ghante baad exam khule */
  const LEARN_UNLOCK_HOURS = Number(window.BACKEND_CONFIG && window.BACKEND_CONFIG.learningIncompleteUnlockHours != null
    ? window.BACKEND_CONFIG.learningIncompleteUnlockHours : 24);

  function serviceStatus() {
    const now = Date.now();
    const registrationOpen = now <= REG_END_MS;
    const examOpen = now <= EXAM_END_MS;
    return {
      registrationEndDate: REG_END,
      examEndDate: EXAM_END,
      registrationOpen: registrationOpen,
      examOpen: examOpen,
      open: registrationOpen && examOpen,
      closed: !examOpen,
      phase: (registrationOpen && examOpen) ? 'open' : ((!registrationOpen && examOpen) ? 'exam_only' : 'closed')
    };
  }

  const LOGIN_MAX_FAIL = 5;
  const LOGIN_BLOCK_MS = 15 * 60 * 1000;

  function lookupMobile(mobile) {
    const m = normMobile(mobile);
    return { registered: !!regs()[m] };
  }

  /* login = mobile + 6 ank ka registration ID. Dono sahi tabhi andar. */
  function loginWithId(mobile, loginId) {
    const m = normMobile(mobile);
    const all = regs();
    const r = all[m];
    if (!r) return { error: 'not_registered' };
    if (r.blockedUntil && Date.now() < r.blockedUntil) {
      return { error: 'blocked', until: r.blockedUntil };
    }
    const given = String(loginId || '').replace(/\D/g, '');
    if (given !== String(r.loginId || '')) {
      r.loginFails = (r.loginFails || 0) + 1;
      if (r.loginFails >= LOGIN_MAX_FAIL) {
        r.loginFails = 0;
        r.blockedUntil = Date.now() + LOGIN_BLOCK_MS;
        saveRegs(all);
        return { error: 'blocked', until: r.blockedUntil };
      }
      saveRegs(all);
      return { error: 'bad_id', remaining: LOGIN_MAX_FAIL - r.loginFails };
    }
    r.loginFails = 0;
    delete r.blockedUntil;
    saveRegs(all);
    setMe(m);
    return r;
  }

  /* "ID bhool gaye?" — OTP sirf isi ek raste par (Fast2SMS stub) */
  function requestLoginOtp(mobile) {
    const m = normMobile(mobile);
    if (!regs()[m]) return { error: 'not_registered' };
    return { sent: true, channel: 'sms' };
  }

  function verifyLoginOtp(mobile, otp) {
    const m = normMobile(mobile);
    const r = regs()[m];
    if (!r) return { error: 'not_registered' };
    const dev = (window.BACKEND_CONFIG && window.BACKEND_CONFIG.otp && window.BACKEND_CONFIG.otp.devCode) || '123456';
    if (String(otp || '').replace(/\D/g, '') !== dev) return { error: 'bad_otp' };
    return { loginId: r.loginId, mobile: m, name: r.name || '' };
  }
  function issueDate() {
    const d = new Date();
    return d.getDate() + ' ' + ['जनवरी','फ़रवरी','मार्च','अप्रैल','मई','जून','जुलाई','अगस्त','सितंबर','अक्टूबर','नवंबर','दिसंबर'][d.getMonth()] + ' ' + d.getFullYear();
  }

  function finishAttempt(id, payload) {
    const a = readAttempt(id);
    if (!a) return { error: 'attempt_not_found' };
    if (a.disqualified) return a.result || { error: 'disqualified' };

    /* deadline beet gaya? client ka bheja payload ignore, stored answers par score,
       aur auto server khud set karta hai (client ke auto flag par bharosa nahi) */
    const late = Date.now() > a.deadlineAt;
    const answers = late ? (a.answers || {}) : ((payload && payload.answers) || a.answers || {});
    const locked = late ? (a.locked || {}) : ((payload && payload.locked) || a.locked || {});
    const auto = late || !!(payload && payload.auto);

    /* sirf is attempt ke 25 prashn gine jaate hain */
    const qs = (a && a.questions) || [];
    const optText = (q, k) => { const o = (q.options || []).find((x) => x.key === k); return o ? o.text : ''; };
    const review = [];          /* answer review sirf submit ke baad, sirf isi attempt ke prashn */
    let score = 0;
    qs.forEach((q) => {
      const sid = q.setId;
      const k = KEY.keys[sid] || {};
      /* jo chuna hai wahi uttar hai — lock karna zaroori nahi (Q116) */
      const chosenKey = answers[sid] || null;
      const isCorrect = !!chosenKey && chosenKey === k.correct;
      if (isCorrect) score++;
      review.push({
        no: q.no, topic: q.topic || '', text: q.text,
        chosenKey: chosenKey, chosenText: chosenKey ? optText(q, chosenKey) : '',
        correctKey: k.correct, correctText: optText(q, k.correct),
        isCorrect: isCorrect,
        locked: !!locked[sid],
        explanation: k.explanation || ''
      });
    });
    const correct = score;                        /* sahi sawaalon ki ginti */
    const questionCount = qs.length || PICK;
    const scoreMarks = correct * MARKS;           /* har sawaal 4 marks */
    const total = questionCount * MARKS;          /* kul 100 */
    const answered = Object.keys(answers || {}).length;      /* kitne prashn attempt kiye (sirf dikhane ke liye) */
    const percent = Math.round(scoreMarks / total * 100);
    /* ek hi niyam: PASS_MARKS ank = pass */
    const pass = scoreMarks >= PASS_MARKS;
    const grade = pass ? gradeFor(scoreMarks) : 'अनुत्तीर्ण';
    const certId = 'PSSC-' + new Date().getFullYear() + '-' + String(readCerts().length + 1).padStart(4, '0');
    const issue = issueDate();

    /* topic-wise summary (result par "आपकी समीक्षा") */
    const stats = {};
    review.forEach((r) => {
      const t = r.topic || '';
      stats[t] = stats[t] || { total: 0, wrong: 0 };
      stats[t].total++;
      if (!r.isCorrect) stats[t].wrong++;
    });
    const topicSummary = Object.keys(stats).map((t) => ({
      examTopic: t,
      learningId: PRACTICE.topicMap[t] || null,
      learningTitle: ((PRACTICE.topics || []).find((x) => x.id === PRACTICE.topicMap[t]) || {}).title || null,
      total: stats[t].total,
      wrong: stats[t].wrong
    }));

    /* fail par retake lock: sirf galat topics ka learning + 30 min cooldown */
    if (!pass) {
      setRetake(review.filter((r) => !r.isCorrect).map((r) => r.topic), id);
    } else {
      clearRetake();
    }

    if (a) { a.finished = true; writeAttempt(a); }
    clearAttempt(id);

    const result = {
      score: scoreMarks, total, percent, pass, grade, correct, questionCount, answered,
      auto, review, topicSummary,
      remark: pass ? grade + ' — उत्तीर्ण' : 'अनुत्तीर्ण',
      certId: pass ? certId : null,
      issueDate: pass ? issue : null
    };
    const mob = normMobile((a && a.candidate && a.candidate.mobile) || me() || '');
    if (pass) saveCert({ id: certId, issueDate: issue, name: (a && a.candidate.name) || '',
                         fatherName: (a && a.candidate.fatherName) || '', mobile: mob,
                         score: scoreMarks, total, percent, grade });
    if (mob) pushHistory({ id: id, mobile: mob, pass: pass, at: Date.now(), certId: pass ? certId : null });
    return result;
  }

  /* ---------- registration + learning mode + retake lock (sirf preview stub) ---------- */
  const PRACTICE = {"meta": {"note": "Server-only. Practice sawaalon ka answer key + exam topic map."}, "keys": {"L01-q1": {"correct": "L01-q1-b", "why": "Collect Request पैसे माँगने का तरीका है। Accept करने पर पैसे कटते हैं, आते नहीं।"}, "L01-q2": {"correct": "L01-q2-b", "why": "नाम या रकम गलत होने पर पैसा गलत जगह चला जाता है — इसलिए दोनों देखें।"}, "L01-q3": {"correct": "L01-q3-b", "why": "QR स्कैन करके आप भुगतान करते हैं — पैसा जाता है। पैसा लेने के लिए दुकानदार को अपना QR दिखाएँ।"}, "L02-q1": {"correct": "L02-q1-b", "why": "बैंक OTP नहीं माँगता। फोन काटकर बैंक के आधिकारिक नंबर पर खुद बात करें।"}, "L02-q2": {"correct": "L02-q2-a", "why": "जल्दी शिकायत से पैसा रोका जा सकता है — 1930 तुरंत।"}, "L02-q3": {"correct": "L02-q3-c", "why": "रिमोट एक्सेस देने पर फोन उनके हाथ में आ जाता है। बैंक कभी ऐसा नहीं माँगता।"}, "L03-q1": {"correct": "L03-q1-b", "why": "masked आधार में कम जानकारी बाहर जाती है — जहाँ चले वहीं वही दें।"}, "L03-q2": {"correct": "L03-q2-b", "why": "DigiLocker के दस्तावेज़ आधिकारिक जारीकर्ता से आते हैं, इसलिए भरोसेमंद हैं।"}, "L03-q3": {"correct": "L03-q3-b", "why": "Biometric Lock से आपकी उँगली या आँख का डेटा बिना अनुमति इस्तेमाल नहीं होता।"}, "L04-q1": {"correct": "L04-q1-b", "why": "2FA पासवर्ड के अलावा दूसरी पुष्टि माँगता है, इसलिए सिर्फ़ पासवर्ड से खाता नहीं खुलता।"}, "L04-q2": {"correct": "L04-q2-b", "why": "ज़रूरत से ज़्यादा अनुमति माँगना खतरे का संकेत है — मना करें।"}, "L04-q3": {"correct": "L04-q3-b", "why": "खुले नेटवर्क पर दूसरे लोग आपका डेटा देख सकते हैं — बैंकिंग अपने मोबाइल डेटा पर करें।"}, "L05-q1": {"correct": "L05-q1-b", "why": "नकली प्रोफ़ाइल से मैसेज हो सकता है — दूसरे माध्यम से पुष्टि करें।"}, "L05-q2": {"correct": "L05-q2-b", "why": "दोस्तों तक सीमित प्रोफ़ाइल से निजी जानकारी कम दिखती है।"}, "L05-q3": {"correct": "L05-q3-b", "why": "सबूत के साथ report करना सही रास्ता है; बहस से नुकसान बढ़ सकता है।"}, "L06-q1": {"correct": "L06-q1-b", "why": "फॉरवर्ड से पहले जाँच — डराने वाले संदेश अक्सर झूठे होते हैं।"}, "L06-q2": {"correct": "L06-q2-b", "why": "पुरानी तस्वीर नई बताना भ्रामक है और लोगों का भरोसा तोड़ता है।"}, "L06-q3": {"correct": "L06-q3-b", "why": "एक ही खबर कई भरोसेमंद स्रोतों पर हो तो भरोसा बनता है; फॉरवर्ड की संख्या सबूत नहीं है।"}}, "topicMap": {"UPI सुरक्षा": "L01", "गलत UPI भुगतान": "L01", "QR Code सुरक्षा": "L01", "भुगतान सत्यापन": "L01", "UPI Collect Request": "L01", "OTP सुरक्षा": "L02", "साइबर शिकायत": "L02", "Cyber Crime Portal": "L02", "Remote Access Fraud": "L02", "KYC सुरक्षा": "L02", "Phishing": "L02", "Aadhaar सुरक्षा": "L03", "Masked Aadhaar": "L03", "DigiLocker": "L03", "Digital Document Verification": "L03", "Aadhaar Biometric Lock": "L03", "Password सुरक्षा": "L04", "Two-Factor Authentication": "L04", "Public Wi-Fi": "L04", "Software Update": "L04", "App Permissions": "L04", "Social Media Privacy": "L05", "Fake Profile": "L05", "Cyberbullying": "L05", "Fake News": "L06"}, "topics": [{"id": "L01", "title": "UPI सुरक्षा", "examTopics": ["UPI सुरक्षा", "गलत UPI भुगतान", "QR Code सुरक्षा", "भुगतान सत्यापन", "UPI Collect Request"]}, {"id": "L02", "title": "साइबर सुरक्षा", "examTopics": ["OTP सुरक्षा", "साइबर शिकायत", "Cyber Crime Portal", "Remote Access Fraud", "KYC सुरक्षा", "Phishing"]}, {"id": "L03", "title": "आधार और DigiLocker", "examTopics": ["Aadhaar सुरक्षा", "Masked Aadhaar", "DigiLocker", "Digital Document Verification", "Aadhaar Biometric Lock"]}, {"id": "L04", "title": "पासवर्ड सुरक्षा", "examTopics": ["Password सुरक्षा", "Two-Factor Authentication", "Public Wi-Fi", "Software Update", "App Permissions"]}, {"id": "L05", "title": "सोशल मीडिया", "examTopics": ["Social Media Privacy", "Fake Profile", "Cyberbullying"]}, {"id": "L06", "title": "फर्जी खबर", "examTopics": ["Fake News"]}]};                 /* {keys, topicMap, topics} */
  const REG_KEY = 'prayagi.registrations';
  const ME_KEY = 'prayagi.me';
  const LEARN_KEY_STORE = 'prayagi.learn';
  const RETAKE_KEY = 'prayagi.retake';
  const LEARNING_WINDOW_MS = 24 * 60 * 60 * 1000; /* 24 ghante */
  const RETAKE_COOLDOWN_MS = 30 * 60 * 1000;      /* 30 minute */

  function readJson(key, dflt) { try { return JSON.parse(localStorage.getItem(key) || 'null') || dflt; } catch (e) { return dflt; } }
  function writeJson(key, v) { try { localStorage.setItem(key, JSON.stringify(v)); } catch (e) {} }
  function normMobile(m) { return String(m || '').replace(/\D/g, '').slice(-10); }

  function me() { try { return localStorage.getItem(ME_KEY) || null; } catch (e) { return null; } }
  function setMe(m) { try { localStorage.setItem(ME_KEY, m); } catch (e) {} }

  function regs() { return readJson(REG_KEY, {}); }
  function saveRegs(o) { writeJson(REG_KEY, o); }

  function register(mobile, name, father, otp) {
    /* OTP abhi band hai (backend.config.js: otp.required = false).
       Provider judne par yahan verify hoga — baaki flow wahi rahega. */
    if (!serviceStatus().registrationOpen) {
      return { error: 'registration_closed', endDate: REG_END };
    }
    const m = normMobile(mobile);
    if (m.length !== 10) return { error: 'mobile_invalid' };
    const all = regs();
    const prev = all[m] || { mobile: m, createdAt: Date.now() };
    all[m] = Object.assign({}, prev, {
      name: (name && String(name).trim()) || prev.name || '',
      fatherName: (father && String(father).trim()) || prev.fatherName || ''
    });
    if (!all[m].loginId) all[m].loginId = newLoginId();
    saveRegs(all);
    setMe(m);
    return all[m];
  }

  /* candidate ki bhasha (record me save) */
  function setLanguage(mobile, lang) {
    const m = normMobile(mobile);
    const all = regs();
    if (!all[m]) return { error: 'not_registered' };
    all[m].lang = (lang === 'en') ? 'en' : 'hi';
    saveRegs(all);
    return { ok: true, lang: all[m].lang };
  }

  function getRegistration(mobile) {
    const m = normMobile(mobile);
    return regs()[m] || null;
  }

  function choosePath(mobile, path) {
    const m = normMobile(mobile);
    const all = regs();
    if (!all[m]) return { error: 'register_first' };
    if (path === 'learn' && !all[m].learningStartedAt) all[m].learningStartedAt = Date.now();
    if (path === 'exam') all[m].learningSkipped = true;
    saveRegs(all);
    return all[m];
  }

  function learnAll() { return readJson(LEARN_KEY_STORE, {}); }
  function learnFor(m) { const a = learnAll(); return a[m] || {}; }
  function saveLearnFor(m, obj) { const a = learnAll(); a[m] = obj; writeJson(LEARN_KEY_STORE, a); }

  /* progress: 6 me se kitne topic khule (page kholna = padh liya) */
  function learningProgress(mobile) {
    const m = normMobile(mobile || me());
    const st = m ? learnFor(m) : {};
    const topics = (PRACTICE.topics || []).map((t) => ({
      id: t.id, title: t.title, completed: !!(st[t.id] && st[t.id].completed)
    }));
    const count = topics.filter((t) => t.completed).length;
    const r = getRegistration(m) || {};
    return {
      topics: topics, count: count, total: topics.length,
      allDone: topics.length > 0 && count >= topics.length,
      startedAt: r.learningStartedAt || null,
      completedAt: r.learningCompletedAt || null,
      skipped: !!r.learningSkipped
    };
  }

  /* topic kholna = padh liya */
  function markTopicRead(topicId, mobile) {
    const m = normMobile(mobile || me());
    if (!m) return { error: 'register_first' };
    const st = learnFor(m);
    st[topicId] = Object.assign({}, st[topicId], { completed: true, at: Date.now() });
    saveLearnFor(m, st);

    const all = regs();
    const total = (PRACTICE.topics || []).length;
    const done = (PRACTICE.topics || []).filter((t) => st[t.id] && st[t.id].completed).length;
    if (all[m] && done >= total) all[m].learningCompletedAt = all[m].learningCompletedAt || Date.now();
    saveRegs(all);
    return learningProgress(m);
  }

  /* practice: optional abhyas, completion se koi lena-dena nahi */
  function checkPractice(topicId, answers, mobile) {
    const m = normMobile(mobile || me());
    const out = [];
    let score = 0, total = 0;
    Object.keys(PRACTICE.keys).forEach((qid) => {
      if (qid.indexOf(topicId + '-') !== 0) return;
      total++;
      const k = PRACTICE.keys[qid];
      const chosen = (answers && answers[qid]) || null;
      const ok = chosen === k.correct;
      if (ok) score++;
      out.push({ qid: qid, chosenKey: chosen, correctKey: k.correct, isCorrect: ok, why: k.why || '' });
    });
    if (m) {
      const st = learnFor(m);
      st[topicId] = Object.assign({}, st[topicId], { score: score, total: total, at: Date.now() });
      saveLearnFor(m, st);
    }
    return { results: out, score: score, total: total };
  }

  /* preview-only: learning screenshots ke liye sahi option keys (deploy na karein) */
  function demoLearnAnswers(topicId) {
    const out = {};
    Object.keys(PRACTICE.keys).forEach((qid) => {
      if (qid.indexOf(topicId + '-') === 0) out[qid] = PRACTICE.keys[qid].correct;
    });
    return out;
  }

  function setRetake(wrongTopics, attemptId, mobile) {
    const m = normMobile(mobile || me());
    const needed = [];
    (wrongTopics || []).forEach((et) => {
      const id = PRACTICE.topicMap[et];
      if (id && needed.indexOf(id) === -1) needed.push(id);
    });
    const all = readJson(RETAKE_KEY, {});
    if (!needed.length) { delete all[m]; writeJson(RETAKE_KEY, all); return; }
    all[m] = { attemptId: attemptId || null, needed: needed, readyAt: Date.now() + RETAKE_COOLDOWN_MS, at: Date.now() };
    writeJson(RETAKE_KEY, all);
  }

  function clearRetake(mobile) {
    const m = normMobile(mobile || me());
    const all = readJson(RETAKE_KEY, {});
    delete all[m];
    writeJson(RETAKE_KEY, all);
  }

  function retakeState(mobile) {
    const m = normMobile(mobile || me());
    const all = readJson(RETAKE_KEY, {});
    const r = all[m];
    if (!r || !r.needed || !r.needed.length) return null;
    const st = learnFor(m);
    const missing = r.needed.filter((id) => !(st[id] && st[id].completed));
    const cooling = Date.now() < (r.readyAt || 0);
    if (!missing.length && !cooling) { delete all[m]; writeJson(RETAKE_KEY, all); return null; }
    const titles = {};
    (PRACTICE.topics || []).forEach((t) => { titles[t.id] = t.title; });
    return {
      needed: r.needed.map((id) => ({ id: id, title: titles[id] || id, completed: !(missing.indexOf(id) >= 0) })),
      missing: missing, readyAt: r.readyAt, cooling: cooling
    };
  }

  /* exam kab khulega */
  function examAccess(mobile) {
    const st = siteState();
    if (!st.live) return { allowed: false, reason: 'demo', launchAt: st.launchAt };
    const m = normMobile(mobile || me());
    const blk = isBlocked(m);
    if (blk) return { allowed: false, reason: 'disqualified', blockedAt: blk.at };
    const r = getRegistration(m);
    if (!r) return { allowed: false, reason: 'register' };

    if (!serviceStatus().examOpen) {
      return { allowed: false, reason: 'exam_closed', endDate: EXAM_END };
    }

    const used = readHistory().filter((h) => normMobile(h.mobile) === m).length;
    if (used >= MAX_ATTEMPTS) {
      return { allowed: false, reason: 'attempts_exhausted', maxAttempts: MAX_ATTEMPTS };
    }

    const rt = retakeState(m);
    if (rt) {
      return { allowed: false, reason: 'retake_locked', readyAt: rt.readyAt, cooling: rt.cooling,
               missing: rt.missing, needed: rt.needed };
    }

    if (r.learningSkipped || r.learningCompletedAt || !r.learningStartedAt) {
      return { allowed: true, reason: 'ok' };
    }
    /* learning chuni hai aur poora nahi hua -> registration ke 24 ghante baad apne aap khul */
    const readyAt = (r.createdAt || r.learningStartedAt) + LEARN_UNLOCK_HOURS * 3600000;
    if (Date.now() >= readyAt) return { allowed: true, reason: 'learning_timeout' };

    return { allowed: false, reason: 'learn_in_progress', readyAt: readyAt, hours: LEARN_UNLOCK_HOURS,
             learning: learningProgress(m) };
  }

  /* preview-only: demo screenshots ke liye sahi option keys (deploy na karein) */
  function demoCorrectKeys() {
    const out = {};
    Object.keys(KEY.keys).forEach((sid) => { out[sid] = KEY.keys[sid].correct; });
    return out;
  }

  return { mode: 'preview-local', DURATION_SEC, startAttempt, getAttempt, saveAnswers, finishAttempt,
           issueHumanCheck, verifyHumanCheck, addViolation, isBlocked, MAX_VIOLATIONS, demoHumanToken,
           listBlocked, unblockCandidate, unblockLog, siteState, goLive,
           demoCorrectKeys, demoLearnAnswers,
           register, getRegistration, choosePath, setLanguage, me, setMe, certificateFor,
           lookupMobile, loginWithId, requestLoginOtp, verifyLoginOtp, serviceStatus,
           learningProgress, markTopicRead, checkPractice, retakeState, examAccess };
})();
