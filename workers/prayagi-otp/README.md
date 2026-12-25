# prayagi-otp Worker

Cloudflare Worker that sends and verifies OTPs through Fast2SMS Smart OTP, so the
Fast2SMS key never ships in the site or app.

- Deployed at: https://prayagi-otp.deepak-kushwaha5276.workers.dev
- Routes: `POST /otp/send` `{phone, purpose}`, `POST /otp/verify` `{phone, purpose, otp}`
- KV: `OTP_KV` (rate-limit counters, 24h TTL)
- Vars: `ALLOWED_ORIGIN`, `OTP_EXPIRY_MINUTES`, `FAST2SMS_OTP_ID`
- Secret: `FAST2SMS_KEY` (set in the Cloudflare dashboard only, never in this repo)
- Fast2SMS OTP ID in use: `940e39ea8a` (WhatsApp, sender +1555-975-8669, no SMS fallback)

Limits: 60s cooldown, 3/15min, 5/day per phone; 5 wrong verifies -> 30min block;
5/10min and 20/day per IP; 200/day global. Origin check rejects other browser origins.
