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
window.BACKEND_CONFIG = {
  mode: 'local',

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

  /* Paper ka structure (Deepak, 27 Dec 17:54):
     har topic se exactly 1 sawaal (25 topic = 25 sawaal), level rotate.
     levelMix ka jod 25 hona chahiye — [4,6,7,8] = 4 easy + 6 medium + 7 hard + 8 hardest.
     Split badalna ho to sirf yahi ek line badalni hai (server side). */
  levelMix: [4, 6, 7, 8],

  /* Marks: har sawaal 4, kul 100, pass 50. */
  marksPerQuestion: 4,
  totalMarks: 100,
  passMarks: 50,

  /* Q114 ka jawab aane par sirf yahi number badalna hai:
     1 = ek hi attempt (result final), 2 = ek retake. */
  maxAttempts: 2,

  /* OTP: sirf "ID bhool gaye?" par (Fast2SMS Smart OTP). Abhi wired nahi.
     Wire karne par: otp.required = true + app_config.otp_required = 'true'.
     devCode sirf PREVIEW ke liye hai (production me hata dein). */
  otp: { required: false, devCode: '123456' },

  /* Supabase project (Deepak ka account). Keys yahan daalni hain, deploy se pehle. */
  supabaseUrl: '',        /* https://<project-ref>.supabase.co */
  supabaseAnonKey: ''     /* anon public key — ye public hone ke liye hi bani hai */
};
