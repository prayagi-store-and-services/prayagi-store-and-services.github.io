/* Token announce (owner order 28 Dec 2026, 16:57; text badla 29 Dec 2026):
 * "Call" dabane par bhi awaaz khud aati hai, aur "Announce" button usi text ko
 * dobara bolta hai - dono jagah ek hi vaakya.
 *   - name ho to: "टोकन नंबर 12, राम कुमार, आपका नंबर आ गया है, कृपया काउंटर पर आ जाइए।"
 *   - naam na ho to: "टोकन नंबर 12, आपका नंबर आ गया है, कृपया काउंटर पर आ जाइए।"
 *   (chup-chaap kuch na hona mana hai)
 * Free only: browser ka apna speech engine. Koi paid TTS, koi API call nahi.
 * Kuch bhi fail ho to yahan se saaf reason wapas aata hai, UI use dikhata hai.
 */

export const ANNOUNCE_REASONS = ['empty', 'unsupported', 'error', 'timeout'];

/** Jo awaaz me bolna hai. Khaali number par '' (bolne layak kuch nahi). */
export function announceText(token, lang = 'hi') {
  const num = token && token.tokenNumber !== null && token.tokenNumber !== undefined
    ? String(token.tokenNumber).trim()
    : '';
  if (!num) return '';
  const name = token && typeof token.name === 'string' ? token.name.replace(/\s+/g, ' ').trim() : '';
  const en = lang === 'en';
  if (en) {
    return name
      ? `Token number ${num}, ${name}, your number is up. Please come to the counter.`
      : `Token number ${num}, your number is up. Please come to the counter.`;
  }
  return name
    ? `टोकन नंबर ${num}, ${name}, आपका नंबर आ गया है, कृपया काउंटर पर आ जाइए।`
    : `टोकन नंबर ${num}, आपका नंबर आ गया है, कृपया काउंटर पर आ जाइए।`;
}

/** Hindi voice mile to wahi, warna null (utterance apni bhasha se bolegi). */
export function pickVoice(voices, lang) {
  const list = Array.isArray(voices) ? voices : [];
  const want = lang === 'en' ? /en[-_]IN/i : /hi[-_]IN/i;
  return list.find((v) => v && want.test(String(v.lang || ''))) || null;
}

/**
 * Ek token announce karo. Hamesha resolve karta hai:
 *   { ok: true, text }                          -> bol diya
 *   { ok: false, reason, text, error? }         -> reason ANNOUNCE_REASONS me se
 * Browser ke bahar test ke liye synth/Utterance inject kiye ja sakte hain.
 */
export function speakToken(token, lang = 'hi', opts = {}) {
  const text = announceText(token, lang);
  if (!text) return Promise.resolve({ ok: false, reason: 'empty', text: '' });

  const synth = 'synth' in opts
    ? opts.synth
    : (typeof window !== 'undefined' ? window.speechSynthesis : null);
  const Utter = 'Utterance' in opts
    ? opts.Utterance
    : (typeof window !== 'undefined' ? window.SpeechSynthesisUtterance : null);

  if (!synth || typeof synth.speak !== 'function' || typeof Utter !== 'function') {
    return Promise.resolve({ ok: false, reason: 'unsupported', text });
  }

  return new Promise((resolve) => {
    let settled = false;
    let timer = null;
    const finish = (result) => {
      if (settled) return;
      settled = true;
      if (timer) clearTimeout(timer);
      resolve({ ...result, text });
    };

    let u;
    try {
      u = new Utter(text);
    } catch (err) {
      finish({ ok: false, reason: 'error', error: String((err && err.message) || err) });
      return;
    }
    u.lang = lang === 'en' ? 'en-IN' : 'hi-IN';
    u.rate = opts.rate || 0.95;
    try {
      const voice = pickVoice(synth.getVoices ? synth.getVoices() : [], u.lang);
      if (voice) u.voice = voice;
    } catch (e) { /* voice list na mile to default awaaz */ }
    u.onend = () => finish({ ok: true });
    u.onerror = (ev) => finish({ ok: false, reason: 'error', error: String((ev && ev.error) || 'speech-error') });

    timer = setTimeout(() => finish({ ok: false, reason: 'timeout' }), opts.timeoutMs || 15000);

    try {
      /* Purani awaaz atki ho to naya click turant bole. */
      if (opts.cancel !== false && typeof synth.cancel === 'function') synth.cancel();
      if (synth.paused && typeof synth.resume === 'function') synth.resume();
      synth.speak(u);
    } catch (err) {
      finish({ ok: false, reason: 'error', error: String((err && err.message) || err) });
    }
  });
}

/** UI ke liye saaf message - koi bhi failure chup-chaap nahi jaata. */
export function announceErrorText(reason, lang = 'hi') {
  const hi = {
    empty: 'इस टोकन का नंबर नहीं है, सुनाया नहीं जा सका।',
    unsupported: 'इस ब्राउज़र में आवाज़ नहीं है — Chrome या Edge में खोलें।',
    error: 'आवाज़ नहीं चली — दोबारा दबाएँ।',
    timeout: 'आवाज़ शुरू नहीं हुई (समय समाप्त) — दोबारा दबाएँ।',
  };
  const en = {
    empty: 'This token has no number, nothing to announce.',
    unsupported: 'This browser cannot speak — open in Chrome or Edge.',
    error: 'Could not speak — press again.',
    timeout: 'Speech did not start (timed out) — press again.',
  };
  const map = lang === 'en' ? en : hi;
  return map[reason] || map.error;
}
