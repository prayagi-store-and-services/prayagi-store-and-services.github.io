/* =====================================================================
   Backend chuno (Q107 ka faisla: Supabase)
   ---------------------------------------------------------------------
   mode: 'local'     -> backend.local.js  (PREVIEW stub, answer key browser me,
                                            sirf apne computer par; deploy NA karein)
         'supabase'  -> backend.supabase.js (asli backend, answer key server par)

   Naya platform (Cloudflare Worker) jodna ho to bas `backend.worker.js`
   banao jisme wahi 6 method hon (startAttempt, getAttempt, saveAnswers,
   finishAttempt, verifyCert) aur yahan mode: 'worker' kar do. index.html
   ya koi doosri file chhedni nahi padegi.
   ===================================================================== */
/* =====================================================================
   LIVE SE PEHLE — ye 4 cheezein zaroori hain (demo me abhi localStorage hai):
     (a) sahi jawab server par ho (public bank me kabhi nahi)
     (b) scoring server par ho (browser me nahi)
     (c) staffPin server par / staff login ke peeche ho
     (d) maanav satyapan + strike count localStorage se Supabase RPC par jaye
   Switch karne ke liye chahiye: mode: 'supabase' + supabaseUrl/supabaseAnonKey.
   DHYAN: is public repo (digital-awareness/ folder) me server/ , schema.sql aur
   seed_*.sql JAAN-BOOJH KAR nahi hain — unme answers aur database schema hote
   hain, jo public nahi jaate. Wo private source me hain aur live karne wale ke
   paas hone chahiye: schema.sql (Supabase SQL Editor me chalayein),
   seed_questions.sql, seed_learn.sql. backend.supabase.js sirf RPC calls karta
   hai (usme koi answer nahi), isliye wo site ke saath jaata hai.
   27 Dec raat: mode 'supabase' ho gaya, backend.local.js site se hata diya.
   ===================================================================== */
window.BACKEND_CONFIG = {
  /* LIVE-BLOCKER: 'local' sirf demo ke liye hai (answers + scoring browser me).
     Live par 'supabase' — tab answers aur scoring server par hote hain. */
  mode: 'supabase',

  /* Sevа limited time — DO tareekhein (Deepak):
     registrationEndDate ka poora din chalta hai, agle din 00:00 IST se naya
     registration band. examEndDate ka poora din chalta hai, uske baad exam band.
     Verify page aur certificate download par koi date gate nahi. */
  registrationEndDate: '2027-03-29',
  examEndDate: '2027-03-31',
  /* Sirf us case me lagta hai jab candidate ne "पहले सीखें" chuna ho AUR learning
     poora na kiya ho: tab registration ke 24 ghante baad exam apne aap khul jata hai.
     Seeda exam chuna ho ya learning poora kar liya ho -> exam turant khulta hai. */
  learningIncompleteUnlockHours: 24,

  /* Paper (Deepak, 27 Dec 18:22): poora bank hi paper hai — 100 sawaal
     (25 topic x 4 level). Koi draw/random nahi. Har sawaal 1 mark, kul 100, pass 50. */
  marksPerQuestion: 1,
  totalMarks: 100,
  passMarks: 50,

  /* SITE LIVE CONTROL (Deepak, 20:03):
     Default = demo (badge dikhta hai, exam band). Admin panel se "साइट लाइव करें"
     par live. Ek baar live = permanent (wapas demo nahi).
     Agar admin pehle na kare to is waqt par apne aap live ho jayegi.
     LIVE flag SERVER par rehta hai (Supabase app_config.live) — localStorage me nahi. */
  launchAt: '2026-12-28T00:00:00+05:30',   /* aaj raat 12:00 IST */

  /* Exam ka samay — ek hi jagah. Badalna ho to bas yahi number. */
  examMinutes: 100,

  /* STAFF: PIN ab yahan nahi hai. PIN ka hash Supabase ke staff_auth table me hai
     (bcrypt), aur admin panel staff_login RPC se 45 minute ka token leta hai.
     go_live / list_blocked / unblock_candidate bina token ke 'permission denied'
     dete hain — config padh kar koi block nahi hata sakta, na site live kar sakta hai. */

  /* Q114 ka jawab aane par sirf yahi number badalna hai:
     1 = ek hi attempt (result final), 2 = ek retake. */
  maxAttempts: 2,

  /* OTP: sirf "ID bhool gaye?" par (Fast2SMS Smart OTP). Abhi wired nahi.
     Wire karne par: otp.required = true + app_config.otp_required = 'true'.
     devCode sirf PREVIEW ke liye hai (production me hata dein). */
  otp: { required: false },   /* true karte hi mobile verify (Fast2SMS widget) zaroori; server par app_config.otp_required bhi true karna hai */

  /* Supabase project (Deepak ka account). Keys yahan daalni hain, deploy se pehle. */
  supabaseUrl: 'https://naballnfjutrxrntpywf.supabase.co',   /* prayagi-digital-awareness (Mumbai nahi, us-east-1) */
  supabaseAnonKey: 'sb_publishable_Kcd1WGdev371zpl-iYZ8pg_svuuTp7W'  /* publishable key — public hone ke liye hi bani hai */
};
