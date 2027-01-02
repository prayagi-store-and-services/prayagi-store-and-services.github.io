/* Single central configuration for token WhatsApp notifications.
 *
 * SECURITY RULE:
 * - NEVER place any Fast2SMS API key, secret, message_id, or phone_number_id here.
 * - `endpointUrl` is the ONLY server address stored in this public repo.
 * - Leave `endpointUrl` empty ('') until the Cloudflare Worker is deployed;
 *   when empty, token booking still completes normally and records 'not_configured'.
 *
 * TEMPLATE NOTE:
 * - The approved Fast2SMS WhatsApp template on file is `prayagi_booking_confirmation`.
 * - Do NOT invent a new template name here. If Fast2SMS requires a dedicated token
 *   template, get it approved first, then update `templateName` and `templateVariables`
 *   in this single file (and in the Cloudflare Worker env vars).
 */

export const WHATSAPP_CONFIG = Object.freeze({
  // Public HTTPS endpoint URL of the deployed Cloudflare Worker (empty until live).
  // Example: 'https://prayagi-whatsapp-notify.<your-subdomain>.workers.dev'
  // When setting this value, also add ONLY that exact origin to connect-src in /token/index.html.
  endpointUrl: 'https://prayagi-otp.deepak-kushwaha5276.workers.dev',

  // Verified Fast2SMS WhatsApp Business sender shown to customers.
  senderName: 'Prayagi Store And Services',
  senderNumber: '+1555-975-8669',

  // Approved template name and its ordered variable keys (no prices, promises, or links).
  templateName: 'prayagi_booking_confirmation',
  // Fast2SMS Message ID 36987 (approved, English, Utility, 4 variables):
  //   {{1}} customer name, {{2}} service name, {{3}} date + time, {{4}} token number.
  templateVariables: Object.freeze(['name', 'service', 'when', 'tokenNumber']),
  // Appointment-booking message keeps its own variables (separate template on the provider).
  bookingTemplateVariables: Object.freeze(['tokenNumber', 'shopName', 'counterLine']),

  // Path appended to `endpointUrl` for the token notification route on the Worker.
  notifyPath: '/notify/token',
  counterLine: 'This token is for the counter.',
  counterLineHi: 'यह टोकन काउंटर पर दिखाने के लिए है।',
  bookingCounterLine: 'Appointment request saved; confirmation comes by email too.',
  bookingCounterLineHi: 'अपॉइंटमेंट अनुरोध दर्ज हुआ; पुष्टि ईमेल पर भी भेजी जाएगी।',

  // Network behavior: short timeout, at most 1 retry after a brief delay.
  requestTimeoutMs: 6000,
  retryDelayMs: 2500,
  maxRetries: 1,
});
