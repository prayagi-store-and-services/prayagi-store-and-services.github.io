# Prayagi Store & Services — WhatsApp Token Notification Worker

This Cloudflare Worker sends **one** approved WhatsApp template message via Fast2SMS when a customer generates a token at `/token/` **or** submits an appointment request at `/#booking` (alongside email confirmation) with explicit consent.

## Zero-Secret Guarantee
- **Never** commit `FAST2SMS_API_KEY` (or any token) into this repository.
- Secrets live strictly inside Cloudflare Worker Secrets.
- The public website only stores the Worker's HTTPS URL in `/firebase/whatsapp-config.js`.

## External Setup Steps (Outside This Workspace)

1. **Confirm / Approve Template in Fast2SMS**
   - Sender on file: **Prayagi Store And Services** (`+1555-975-8669`).
   - Existing approved booking template: `prayagi_booking_confirmation`.
   - **Important:** Do **not** invent a token template name. If Fast2SMS requires a separate token template containing only `{{1}}` (Token # / Booking ref), `{{2}}` (Shop name), and `{{3}}` (Short counter/email line — no prices, no promises, no links), submit it for approval in Fast2SMS first.
   - Note the approved template's `message_id` and your WhatsApp `phone_number_id` from the Fast2SMS panel.

2. **Deploy the Cloudflare Worker (Free Tier)**
   ```bash
   cd workers/whatsapp-notify
   cp wrangler.toml.example wrangler.toml
   npx wrangler login
   npx wrangler secret put FAST2SMS_API_KEY
   npx wrangler secret put FAST2SMS_MESSAGE_ID
   npx wrangler secret put FAST2SMS_PHONE_NUMBER_ID
   npx wrangler deploy
   ```
   *(Optional: also add a free Cloudflare Rate Limiting rule on the Worker route for global multi-PoP rate limiting beyond per-isolate limits.)*

3. **Connect the Website**
   - Set `endpointUrl` in `/firebase/whatsapp-config.js` to your exact Worker URL (e.g. `https://prayagi-whatsapp-notify.<your-subdomain>.workers.dev`).
   - If you approved a dedicated token template, update `templateName` (and `templateVariables` if needed) in `/firebase/whatsapp-config.js` **and** `TEMPLATE_NAME` / `TEMPLATE_VARIABLE_ORDER` in `wrangler.toml`.
   - Add **only** that exact Worker origin (never `*` and never `unsafe-inline`) to `connect-src` in `/token/index.html` and the homepage CSP (if set).
   - Note: `https://prayagi-store-and-services.github.io` is allowed by default in `ALLOWED_ORIGINS`.

## Endpoint Contract

`POST <worker-url>` (requires `Origin` header matching `ALLOWED_ORIGINS`)

Request JSON (max 4 KB) — `kind` is `"token"` (default) or `"booking"`:
```json
{
  "kind": "token",
  "to": "9876543210",
  "templateName": "prayagi_booking_confirmation",
  "variables": {
    "tokenNumber": "#12",
    "shopName": "Prayagi Store And Services",
    "counterLine": "This token is for the counter."
  }
}
```
For appointment requests, `"kind": "booking"` sends a safe date/time reference (e.g. `"2026-12-26 10:30"`) in `tokenNumber` and `"Appointment request saved; confirmation comes by email too."` in `counterLine`.

Success JSON (`200`):
```json
{
  "ok": true,
  "status": "sent",
  "templateName": "prayagi_booking_confirmation",
  "messageId": "provider_request_id"
}
```

Error JSON (`400` / `403` / `413` / `429` / `502` / `503`):
```json
{
  "ok": false,
  "error": "Short safe message without secrets or phone numbers."
}
```

## OTP Rate Limiting Endpoints (Same Worker)

All limits live in one place: `OTP_RATE_LIMITS` in `otp.js` (overridable via `wrangler.toml` `[vars]` without changing the website).

| Scope | Limit |
|---|---|
| Per phone cooldown | 1 OTP per 60 seconds |
| Per phone window | Max 3 OTPs in 15 minutes |
| Per phone daily | Max 5 OTPs in 24 hours |
| Per phone wrong OTP tries | Block for 30 minutes after 5 wrong attempts |
| Per IP window | Max 5 OTPs in 10 minutes |
| Per IP daily | Max 20 OTPs in 24 hours |
| Global wallet cap | Max 200 OTPs in 24 hours (exact count logged server-side; optional `ALERT_WEBHOOK_URL` notified once per 24h) |

### Send OTP — `POST <worker-url>/otp/send`
(Or `POST <worker-url>` with `"action": "otp_send"`.)

Request JSON (max 2 KB; strictly these fields):
```json
{
  "phone": "9876543210",
  "purpose": "login"
}
```
Allowed `purpose`: `"login"`, `"token"`, `"appointment"`.

Check order: `phone_verify_blocked` (active 30-min lockout) → `phone_cooldown` → `phone_window` → `phone_daily` → `ip_window` → `ip_daily` → `global_cap`.

Allowed (`200`):
```json
{
  "status": "allowed",
  "waitSeconds": 60,
  "requestId": "otp_0123456789abcdef"
}
```

Blocked (`429`):
```json
{
  "status": "blocked",
  "reason": "phone_cooldown",
  "waitSeconds": 42,
  "requestId": "otp_0123456789abcdef"
}
```
Never returns the OTP, raw phone numbers, another customer's number, or the global count.

### Verify OTP — `POST <worker-url>/otp/verify`
(Or `POST <worker-url>` with `"action": "otp_verify"`.)

Request JSON:
```json
{
  "phone": "9876543210",
  "purpose": "login",
  "otp": "123456"
}
```
Returns `{ "status": "verified", "waitSeconds": 0, "requestId": "...", "customToken": "<firebase_custom_jwt>" }` (`200`, `customToken` included when `FIREBASE_CLIENT_EMAIL` + `FIREBASE_PRIVATE_KEY` secrets are set so Firestore rules can verify `request.auth.token.otpVerified == true` and `request.auth.token.verifiedMobile == mobile`), or `{ "status": "blocked", "reason": "invalid_otp" | "phone_verify_blocked", "waitSeconds": <sec>, "requestId": "..." }` (`400` / `429`).

### Production Note on Persistence
Bind a Cloudflare KV namespace (`OTP_KV`) in `wrangler.toml` so counters persist across restarts and edge PoPs (in-memory storage is only for local tests). Note that KV is eventually consistent across PoPs; for strict single-writer atomic counts under heavy concurrent bursts, a Durable Object can replace the KV adapter later.

To enforce server-verified OTP in Firestore Rules (`tokens` and `bookings`), also set these Cloudflare Worker secrets from a Firebase Service Account JSON (`netra-ai-jan`):
- `FIREBASE_CLIENT_EMAIL`
- `FIREBASE_PRIVATE_KEY` (PKCS#8 PEM)

