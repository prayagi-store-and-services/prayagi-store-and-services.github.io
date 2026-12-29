/* Owner order 28 Dec 2026: Call ke saath alag Announce button - token ka naam
 * aur number browser ki apni awaaz me. Fail ho to saaf reason, chup-chaap nahi.
 * Owner order 29 Dec 2026: Call aur Announce dono par ek hi vaakya -
 * "… आपका नंबर आ गया है, कृपया काउंटर पर आ जाइए।" */
import test from 'node:test';
import assert from 'node:assert/strict';
import { ANNOUNCE_REASONS, announceErrorText, announceText, pickVoice, speakToken } from '../firebase/token-announce.js';

/* Dono button (Call aur Announce) ka ek hi text. */
const TAIL_HI = ', आपका नंबर आ गया है, कृपया काउंटर पर आ जाइए।';
const TAIL_EN = ', your number is up. Please come to the counter.';

/* Nakli speech engine: jo bhi speak() me gaya wo record karta hai. */
function fakeSynth(behaviour = 'end') {
  const spoken = [];
  const synth = {
    spoken,
    cancelled: 0,
    paused: false,
    getVoices: () => [{ name: 'Google हिन्दी', lang: 'hi-IN' }, { name: 'English India', lang: 'en-IN' }],
    cancel() { synth.cancelled += 1; },
    resume() {},
    speak(u) {
      spoken.push(u);
      if (behaviour === 'end') setTimeout(() => u.onend && u.onend(), 0);
      if (behaviour === 'error') setTimeout(() => u.onerror && u.onerror({ error: 'synthesis-failed' }), 0);
      if (behaviour === 'throw') throw new Error('speak-blocked');
      /* behaviour 'silent': kabhi end nahi -> timeout */
    },
  };
  return synth;
}
class FakeUtterance {
  constructor(text) { this.text = text; }
}

test('naam ho to token number aur naam dono bolta hai', () => {
  assert.equal(announceText({ tokenNumber: 12, name: 'राम कुमार' }, 'hi'), `टोकन नंबर 12, राम कुमार${TAIL_HI}`);
  assert.equal(announceText({ tokenNumber: 12, name: 'Ram Kumar' }, 'en'), `Token number 12, Ram Kumar${TAIL_EN}`);
});

test('naam na ho to sirf token number - extra comma nahi', () => {
  assert.equal(announceText({ tokenNumber: 7 }, 'hi'), `टोकन नंबर 7${TAIL_HI}`);
  assert.equal(announceText({ tokenNumber: 7, name: '' }, 'hi'), `टोकन नंबर 7${TAIL_HI}`);
  assert.equal(announceText({ tokenNumber: 7, name: '   ' }, 'hi'), `टोकन नंबर 7${TAIL_HI}`);
  assert.equal(announceText({ tokenNumber: 7, name: null }, 'en'), `Token number 7${TAIL_EN}`);
});

test('naam ke extra space ek kar deta hai (awaaz theek aaye)', () => {
  assert.equal(announceText({ tokenNumber: 3, name: '  सीता   देवी ' }, 'hi'), `टोकन नंबर 3, सीता देवी${TAIL_HI}`);
});

test('number na ho to kuch bolne layak nahi', () => {
  assert.equal(announceText({ name: 'राम' }, 'hi'), '');
  assert.equal(announceText(null, 'hi'), '');
  assert.equal(announceText({ tokenNumber: '' }, 'hi'), '');
});

test('speakToken: bol diya to ok true aur sahi text', async () => {
  const synth = fakeSynth('end');
  const res = await speakToken({ tokenNumber: 21, name: 'अनीता' }, 'hi', { synth, Utterance: FakeUtterance });
  assert.equal(res.ok, true);
  assert.equal(res.text, `टोकन नंबर 21, अनीता${TAIL_HI}`);
  assert.equal(synth.spoken.length, 1);
  assert.equal(synth.spoken[0].text, `टोकन नंबर 21, अनीता${TAIL_HI}`);
  assert.equal(synth.spoken[0].lang, 'hi-IN');
  assert.equal(synth.spoken[0].voice.lang, 'hi-IN');
  assert.equal(synth.cancelled, 1, 'purani awaaz cancel karke turant bolna chahiye');
});

test('speakToken: browser me awaaz hi nahi to unsupported', async () => {
  const res = await speakToken({ tokenNumber: 5, name: 'क' }, 'hi', { synth: null, Utterance: FakeUtterance });
  assert.equal(res.ok, false);
  assert.equal(res.reason, 'unsupported');
  assert.equal(res.text, `टोकन नंबर 5, क${TAIL_HI}`);
});

test('speakToken: engine error de to reason error, chup nahi', async () => {
  const res = await speakToken({ tokenNumber: 9 }, 'hi', { synth: fakeSynth('error'), Utterance: FakeUtterance });
  assert.equal(res.ok, false);
  assert.equal(res.reason, 'error');
  assert.equal(res.error, 'synthesis-failed');
});

test('speakToken: speak() throw kare to bhi reason milta hai', async () => {
  const res = await speakToken({ tokenNumber: 9 }, 'hi', { synth: fakeSynth('throw'), Utterance: FakeUtterance });
  assert.equal(res.ok, false);
  assert.equal(res.reason, 'error');
  assert.match(res.error, /speak-blocked/);
});

test('speakToken: awaaz shuru hi na ho to timeout', async () => {
  const res = await speakToken({ tokenNumber: 9 }, 'hi', { synth: fakeSynth('silent'), Utterance: FakeUtterance, timeoutMs: 30 });
  assert.equal(res.ok, false);
  assert.equal(res.reason, 'timeout');
});

test('speakToken: token number hi nahi to empty, kuch bolne ki koshish nahi', async () => {
  const synth = fakeSynth('end');
  const res = await speakToken({ name: 'राम' }, 'hi', { synth, Utterance: FakeUtterance });
  assert.equal(res.ok, false);
  assert.equal(res.reason, 'empty');
  assert.equal(synth.spoken.length, 0);
});

test('har failure ka saaf message dono bhasha me', () => {
  for (const reason of ANNOUNCE_REASONS) {
    const hi = announceErrorText(reason, 'hi');
    const en = announceErrorText(reason, 'en');
    assert.ok(hi && hi.length > 5, `hi message missing for ${reason}`);
    assert.ok(en && en.length > 5, `en message missing for ${reason}`);
    assert.notEqual(hi, en);
  }
  assert.match(announceErrorText('unsupported', 'hi'), /आवाज़ नहीं/);
  assert.match(announceErrorText('error', 'en'), /again/i);
});

test('voice: Hindi voice chunte hain, na mile to null', () => {
  assert.equal(pickVoice([{ lang: 'en-IN' }], 'hi'), null);
  assert.equal(pickVoice([{ lang: 'en-US' }, { lang: 'hi-IN' }], 'hi').lang, 'hi-IN');
  assert.equal(pickVoice([{ lang: 'hi-IN' }, { lang: 'en-IN' }], 'en').lang, 'en-IN');
  assert.equal(pickVoice(undefined, 'hi'), null);
});
