/* Single central public config for OTP requests.
 *
 * SECURITY RULE:
 * - NEVER place any Fast2SMS API key, OTP pepper, or secret here.
 * - By default, OTP shares the exact same Cloudflare Worker origin as WhatsApp notifications
 *   (`WHATSAPP_CONFIG.endpointUrl`). Override `endpointUrl` only if your Worker URL differs.
 * - Leave empty until the Worker is deployed; when empty, OTP calls fail safely with a
 *   plain Hindi message and send nothing.
 */
import { WHATSAPP_CONFIG } from './whatsapp-config.js';

export const OTP_GLOBAL_CAP_MESSAGE_HI =
  'Aaj OTP ki seema puri ho gayi hai, kal dobara koshish karein ya counter par aayein.';

export const OTP_CONFIG = Object.freeze({
  get endpointUrl() {
    return String(WHATSAPP_CONFIG.endpointUrl || '').trim().replace(/\/+$/, '');
  },
  sendPath: '/otp/send',
  verifyPath: '/otp/verify',
  allowedPurposes: Object.freeze(['login', 'token', 'appointment']),
  requestTimeoutMs: 6000,
  defaultCooldownSeconds: 60,
  globalCapMessageHi: OTP_GLOBAL_CAP_MESSAGE_HI,
});
