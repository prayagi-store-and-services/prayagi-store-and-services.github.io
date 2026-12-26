# UI reel log — Prayagi site

Deepak jo UI reels bhejte hain, unka ek jagah record. Har entry: reel ID, ek line, kya lena hai, kya nahi lena hai, status.

**Status ka matlab**
- `accepted` — design me jaa raha hai (jo "lena" likha hai wahi).
- `sirf-idea` — poora look nahi, sirf ek chhoti cheez idea ke taur par.
- `rejected` — kuch nahi le rahe.
- `reference` — UI reel nahi hai, sirf technical reference.
- `galti se bachna` — reel me koi galti dikhayi gayi hai; humein wahi nahi karni.

**Ghar ke rules (har reel par lagu)**
- Login ka final look ek hi rahega: white card, lavender gradient, 6 digit boxes, neutral/galat/sahi states, "N tries left" counter. Login par roz naya style nahi.
- Koi heavy asset nahi: extra page weight 60KB se kam, koi external font ya CDN nahi (system font stack).
- Mobile-first 390px; desktop 1280px par bhi theek.
- Sirf wahi cheez lete hain jo customer ka asli kaam aasan kare — dikhawa nahi.

---

## 1. Df6AutYhxTC — nileshblog
**Ek line:** Password hashing ka explainer reel, koi UI nahi.
- **Lena:** kuch nahi (UI me). Idea kaam aaya: password kabhi plaintext store nahi, isi liye PBKDF2 client-side + pepper HMAC wala rasta chuna.
- **Nahi lena:** kuch nahi.
- **Status:** `reference`

## 2. DhR5VlCRg0o — @uixalamin75 ("OTP Slingshot in React")
**Ek line:** Lavender gradient par white rounded card, 6 alag digit boxes, neutral/galat/sahi states aur "N tries left" counter.
- **Lena:** white card ~24px radius lavender gradient par; 6 alag digit boxes 48px (radius 12), focus par active box highlight; teen states neutral/galat/sahi; "N tries left" counter jo hamare rate limit (5 galat / 10 min) se seedha map ho; title + chhota subtitle jisme masked number (+91 92•• •••09).
- **Nahi lena:** 3D lock/key, GSAP, React, Tailwind. Source React me hai, humein plain CSS/JS chahiye.
- **Status:** `accepted` — yahi staff login ka base look hai.

## 3. DgubazbT97G — @u_uzzal4620 ("Catch the Button")
**Ek line:** Login form jisme Sign in button cursor se bhaagta hai jab tak dono fields bhar na jayein, phir card neon-green glow ke saath "You're in!" ho jata hai (pure HTML/CSS/JS).
- **Lena (sirf idea):** field valid hote hi tick; neeche chhoti hint line jo state batati hai ("Fill both fields"); success par card par halka glow (green, ~3KB CSS).
- **Nahi lena:** bhaagta button (mobile par cursor nahi hota, keyboard user ke liye focus trap, conversion girta hai); dark neon-green theme (dhoop me / kam brightness par readability kharab).
- **Status:** `sirf-idea`

## 4. DdWWd8OTBoO — code.xr ("Glassy OTP Animation")
**Ek line:** Dark glassmorphism card me 4 digit OTP, resend countdown ("Resend in 00:39"), gold "Verify & Proceed" button, phir green "Verified Successfully / Verified & Secured" state (React + CSS + Framer Motion).
- **Lena (sirf idea):** resend countdown ko plain text me dikhana ("Resend in 00:39") — user ko pata rahe kitna intezaar hai; verified state me bada tick + do line ka confirmation.
- **Nahi lena:** glassmorphism blur + dark theme (hamara card white/lavender hai, dark me readability aur battery dono kharab), gold CTA (hamara teal/primary hi rahega), Framer Motion (React dependency).
- **Status:** `sirf-idea`

## 5. DhaLojJPwEP — @_code_and_chill_ ("OTP Animation — Liquid Glass")
**Ek line:** Liquid-glass card me 4 boxes, "It checks itself once you finish" — aakhri digit bharte hi khud verify ho jata hai, koi Verify button nahi; phir green tick "Verified — You're all set."
- **Lena (sirf idea):** aakhri digit bharte hi auto-submit — ek tap bachta hai. Hamare 6-digit box par yahi lagayenge (galat hone par turant red state + tries counter kam).
- **Nahi lena:** liquid glass blur/reflection, dark theme, 4-digit length (hamara OTP 6 digit hai).
- **Status:** `sirf-idea`

## 6. DhaTahls4KC — @koustubh.ai
**Ek line:** OTP API rate limiting ka system-design reel — "2 second me 200 requests kaise nikal jaati hain", fixed window counter ka bug, aur fix (sliding window, token bucket, shared Redis, 429 + Retry-After).
- **Lena:** kuch nahi — humara worker pehle se sliding-window + 429 + Retry-After karta hai (5 galat / 10 min, IP cap 20). Reel ne bas confirm kiya ki hamara tarika sahi hai.
- **Nahi lena:** kuch nahi.
- **Status:** `reference` (UI reel nahi hai)

---

# Netra Train

Netra Train ka apna hissa: Telegram bot @NetraTrainBot, site `/netra-tracking/` (PNR, train status, running status, flight, trains-between-stations), aur planned Android app (station board 10m, destination alarm, TTS announcement, flight pre-landing alarm; F-Droid only, no Play Services, free only).

## 7. DhHobiqM7M_ — @technolobe (TrainRadar, trainradar.co.in)
**Ek line:** Poora Indian railway network ek interactive map par — live trains dots, station lookup + live station board, train follow karna, aur 3D scenic routes browser me (web-based, koi app nahi).
- **Lena (kaam ke, teen):**
  1. **Map view** — trains ka live dot map par. Hamare paas map hai hi nahi.
  2. **"Trains near me"** — location se aas-paas guzarti trains.
  3. **Station board web par** — TrainRadar me browser me live arrivals/departures hai; hamare paas ye sirf app plan me hai.
- **Nahi lena:** 3D scenic routes (WebGL + bade assets, F-Droid build bhaari, customer ke kaam ka nahi).
- **Free tier + F-Droid:** haan — map ke liye Leaflet (~150KB, open source) + OSM tiles, station lat/long free dataset se. Train ki position **anumanit** hogi (last reported station + schedule), GPS nahi — map par "अनुमानित" likhna zaroori. Dhyan: OSM tile policy heavy use allow nahi karti, isliye apne worker se proxy + proper User-Agent + cache, aur app me map ke bina list fallback.
- **Status:** `sirf-idea` (map + nearby trains + station board)

## 8. Dha6RFbxOyD — @samajhgaya.tech
**Ek line:** "MAKE IT SECURE — Part 4: SSRF Protection" — security series ka reel: server se koi bhi user-supplied link fetch na karo, warna `localhost/keys`, internal server, secrets tak rasta ban jata hai (caption: "Claude, mere app ko production ready bana do").
- **Lena:** ek rule apne worker ke liye — jo URL user bheje use server se fetch **na** karein; agar kabhi link-preview jaisa kaam aaye to host **allowlist** + private IP block (127.0.0.1, 10.x, 169.254.x) + sirf https.
- **Nahi lena:** koi UI cheez nahi hai.
- **Status:** `reference` (security, UI reel nahi)

## 9. DhE7-RePFW0 — @starloom.in (Vault)
**Ek line:** OTP screen jo bank vault ki tarah khulti hai — har digit dial ghumata hai aur ring ka 1/6 hissa jalata hai; galat code par laal + wheel jam, sahi par bolts khul kar "Access Granted".
- **Lena:** kuch nahi. Idea accha hai par React + GSAP par chalta hai — hamara page weight <60KB, no CDN library, isliye yahan possible nahi.
- **Nahi lena:** vault/door animation, ring dial, "Access Granted" reveal.
- **Status:** `showpiece`

## 10. DhWShJPMXmf — @starloom.in (Dominoes)
**Ek line:** "OTP that falls like dominoes" — sahi code chhe dominoes ek-ek karke girada deta hai, galat code doosri par ruk kar laal ho jata hai (React + GSAP).
- **Lena:** bas ek soch — galat code ka feedback **ek jagah** ruk kar dikhe (hamare paas ye pehle se hai: boxes laal + "N tries left").
- **Nahi lena:** domino animation, per-digit physics.
- **Status:** `showpiece`

## 11. Dg2SJVmvAdV — @renderloop.ui
**Ek line:** OTP input jisme galat code boxes ko dominoes ki tarah gira deta hai, aur sahi code button par "stamp" lagata hai (React + Tailwind; demo ek ticket site — Handbill — ke andar).
- **Lena:** kuch nahi — hamara auto-submit + green tick + "sahi" state pehle se yahi kaam sasta karta hai.
- **Nahi lena:** boxes girana, stamp animation.
- **Status:** `showpiece`

## 12. Dfhu74rSa9a — @techlordsbywlm
**Ek line:** "Mass assignment" ki galti — signup form me sirf naam/email/password tha, par server ne `User.create(req.body)` likha, to attacker ne request me `"isAdmin": true` bhej diya aur subah tak admin ban gaya (OWASP ka classic example).
- **Galti kya hai:** request body ko **jaisa aaya waisa** database me daal dena. User jo field bhejta hai wahi save ho jata hai — role, plan, price, verified flag, sab.
- **Kahan ho sakti hai:** signup/profile update, order create, booking/token create, koi bhi `create(req.body)` / `setDoc(doc, {...body})` / `Object.assign` jahan form ka poora object DB me chala jaye. Sabse khatarnak jab **role ya permission** wali field usi doc me ho.
- **Bachne ke 3 kaam (reel ke):** (1) allowlist — sirf wahi fields lo jo user bhar sakta hai; (2) role sirf server set kare, request se kabhi nahi; (3) har admin kaam se pehle server par check karo ki user sach me admin hai (sirf button chhupana kaafi nahi).
- **Hamare repo me check (27 Dec 03:10):** **nahi, hum ye galti nahi kar rahe.** `firestore.rules` har collection par `keys().hasOnly([...])` allowlist lagata hai — `tokens` (line ~177), `customers` (~406), `staff_allowlist` (~429). Role kabhi request body se nahi aata: `firebase/core.js:159-174` role `staff_allowlist` doc se aur owner email rules ke `isOwner()`/`isStaff()` se aata hai; `staff_allowlist` likhna sirf owner ko allowed hai. Dono workers Firestore me kuch likhte hi nahi (koi write call nahi) — OTP worker sirf custom token sign karta hai, jisme claims wo khud set karta hai.
- **Chhoti cheezein (aaj implement nahi):** `login_log` create par `hasOnly` nahi (apne uid me extra field daal sakte hain — harmless); `staff/staff.js:375` me `{...patch}` — agar UI koi naya key bheje jo rules allowlist me nahi, to write fail hoga (robustness, security nahi).
- **Status:** `galti se bachna` (koi UI cheez nahi)
