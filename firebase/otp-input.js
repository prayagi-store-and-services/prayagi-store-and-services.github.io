/* OTP input animation.
 *
 * Wraps an existing OTP <input> with six digit tiles (3 + 3, dash in between)
 * and gives it four visual states: idle, checking, error, success.
 *
 * The native input is never replaced and never loses its id or value: it stays
 * on top of the tiles as the only source of truth. Everything that already
 * reads input.value (send/verify handlers, tests) keeps working unchanged.
 *
 * No dependency, no animation loop. Only transform/opacity are animated, so it
 * costs nothing on battery. prefers-reduced-motion is honoured in the CSS.
 */

const STATES = new Set(['idle', 'checking', 'error', 'success']);

const CHECK_SVG =
  '<svg class="otp-anim__check" viewBox="0 0 48 48" aria-hidden="true">' +
  '<path d="M12 25.5 L20.5 34 L36 15" /></svg>';

function digitsOf(value, length) {
  return String(value || '').replace(/\D/g, '').slice(0, length);
}

/**
 * Turn a plain OTP input into the animated one.
 * @param {HTMLInputElement} input
 * @param {{length?: number}} [options]
 * @returns {{setState: (name: string) => void, refresh: () => void, el: HTMLElement} | null}
 */
export function enhanceOtpInput(input, options = {}) {
  if (!input || input.dataset.otpAnim === 'on') return null;

  const length = Math.max(4, Math.min(8, Number(options.length) || Number(input.maxLength) || 6));
  const half = Math.ceil(length / 2);

  const wrap = document.createElement('div');
  wrap.className = 'otp-anim';
  wrap.dataset.state = 'idle';

  const tiles = document.createElement('div');
  tiles.className = 'otp-anim__tiles';
  tiles.setAttribute('aria-hidden', 'true');

  const tileEls = [];
  const groupA = document.createElement('div');
  groupA.className = 'otp-anim__group';
  const groupB = document.createElement('div');
  groupB.className = 'otp-anim__group';
  const sep = document.createElement('span');
  sep.className = 'otp-anim__sep';
  const bang = document.createElement('span');
  bang.className = 'otp-anim__bang';
  bang.textContent = '!';

  for (let i = 0; i < length; i += 1) {
    const tile = document.createElement('span');
    tile.className = 'otp-anim__tile';
    const dot = document.createElement('span');
    dot.className = 'otp-anim__dot';
    tile.appendChild(dot);
    tileEls.push(tile);
    (i < half ? groupA : groupB).appendChild(tile);
  }

  tiles.append(groupA, sep, bang, groupB);
  wrap.append(tiles);

  // The native input goes on top and stays focusable.
  input.classList.add('otp-anim__native');
  input.setAttribute('autocomplete', input.getAttribute('autocomplete') || 'one-time-code');
  if (!input.getAttribute('aria-label')) input.setAttribute('aria-label', `${length} digit OTP`);
  input.dataset.otpAnim = 'on';

  const parent = input.parentNode;
  if (!parent) return null;
  parent.insertBefore(wrap, input);
  wrap.appendChild(input);
  wrap.insertAdjacentHTML('beforeend', CHECK_SVG);

  let resetTimer = 0;

  function paint() {
    const value = digitsOf(input.value, length);
    tileEls.forEach((tile, i) => {
      const ch = value[i] || '';
      const label = tile.querySelector('.otp-anim__dot');
      if (ch) {
        if (label) label.remove();
        tile.textContent = ch;
        tile.classList.add('is-filled');
      } else {
        tile.classList.remove('is-filled');
        if (!label) {
          const dot = document.createElement('span');
          dot.className = 'otp-anim__dot';
          tile.appendChild(dot);
        } else if (tile.firstChild !== label) {
          tile.textContent = '';
          tile.appendChild(label);
        }
      }
    });
    // The checking dot sits in the first empty slot.
    const nextEmpty = tileEls[value.length] || tileEls[length - 1];
    tileEls.forEach((tile) => {
      const dot = tile.querySelector('.otp-anim__dot');
      if (dot) dot.style.visibility = tile === nextEmpty ? 'visible' : 'hidden';
    });
  }

  function setState(name) {
    const state = STATES.has(name) ? name : 'idle';
    wrap.dataset.state = state;
    if (resetTimer) {
      clearTimeout(resetTimer);
      resetTimer = 0;
    }
    if (state === 'error') {
      // Let the shake finish, then go back to normal so retyping looks clean.
      resetTimer = setTimeout(() => {
        if (wrap.dataset.state === 'error') wrap.dataset.state = 'idle';
      }, 700);
    }
    if (state === 'success') input.blur();
    paint();
  }

  input.addEventListener('input', () => {
    const clean = digitsOf(input.value, length);
    if (clean !== input.value) input.value = clean;
    if (wrap.dataset.state === 'error' || wrap.dataset.state === 'success') {
      wrap.dataset.state = 'idle';
    }
    paint();
  });

  input.addEventListener('focus', () => {
    if (wrap.dataset.state === 'success') wrap.dataset.state = 'idle';
    paint();
  });

  paint();

  return { setState, refresh: paint, el: wrap };
}

export default enhanceOtpInput;
