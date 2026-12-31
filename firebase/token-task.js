/**
 * Token se Google Task — AUTO (owner order 31 Dec 2026, Q220).
 *
 * Token booking kabhi task par depend nahi karti: ye module kabhi throw nahi
 * karta, bas {status:'created'|'skipped', reason} wapas deta hai. Duplicate
 * task na bane isliye notes me `tokenId: <id>` marker jaata hai aur banane se
 * pehle list me wahi marker dhoonda jaata hai.
 */

export function buildTokenTask(token = {}) {
  const t = token || {};
  const num = Number(t.tokenNumber) > 0 ? `#${Number(t.tokenNumber)}` : '';
  const service = String(t.serviceName || '').trim();
  const name = String(t.name || '').trim();
  const head = [service, name].filter(Boolean).join(' — ');
  const title = ([head, num].filter(Boolean).join(' ') || `टोकन कार्य ${num}`.trim()).slice(0, 120);
  const lines = [];
  if (t.tokenNumber) lines.push(`टोकन: #${t.tokenNumber}`);
  if (t.date) lines.push(`तारीख: ${t.date}`);
  if (name) lines.push(`नाम: ${name}`);
  if (t.mobile) lines.push(`मोबाइल: ${t.mobile}`);
  if (service) lines.push(`सेवा: ${service}`);
  if (t.amount) lines.push(`राशि: ${t.amount}`);
  if (t.note) lines.push(`नोट: ${t.note}`);
  if (t.id) lines.push(`tokenId: ${t.id}`);
  return { title, notes: lines.join('\n').slice(0, 500) };
}

export function findTokenTask(tasks = [], tokenId = '') {
  const id = String(tokenId || '').trim();
  if (!id) return null;
  const marker = `tokenId: ${id}`;
  for (const task of Array.isArray(tasks) ? tasks : []) {
    if (String(task?.notes || '').includes(marker)) return task;
  }
  return null;
}

export function tokenTaskStateKey(tokenId) {
  return `prayagi:tokenTask:${String(tokenId || '')}`;
}

/* localStorage-backed per-token state (rules me naya field nahi jodna pada).
   Storage band ho ya kharab ho to bhi panel chalta rahe. */
export function makeTokenTaskStore(getStorage) {
  const storage = () => {
    try {
      return typeof getStorage === 'function' ? getStorage() : getStorage;
    } catch (e) {
      return null;
    }
  };
  return {
    get(tokenId) {
      try {
        const s = storage();
        const raw = s && s.getItem(tokenTaskStateKey(tokenId));
        if (!raw) return null;
        const parsed = JSON.parse(raw);
        return parsed && typeof parsed === 'object' ? parsed : null;
      } catch (e) {
        return null;
      }
    },
    set(tokenId, state) {
      try {
        const s = storage();
        if (!s || !tokenId) return;
        s.setItem(tokenTaskStateKey(tokenId), JSON.stringify({ ...state, at: Date.now() }));
      } catch (e) {
        /* quota/private mode - panel par koi asar nahi */
      }
    },
  };
}

/**
 * Token ka Google Task banao (ya pehle se bana ho to wahi lauta do).
 * Kuch bhi galat ho to {status:'skipped', reason} - caller ka flow kabhi nahi rukta.
 */
export async function createTokenTask({ token, accessToken, listId = '@default', api, store } = {}) {
  const save = (state) => {
    try {
      store?.set?.(token?.id, state);
    } catch (e) {
      /* store fail ho to bhi task ka result wapas jaata hai */
    }
    return state;
  };
  if (!token || !token.id) return { status: 'skipped', reason: 'no-token-id' };
  if (!accessToken) return save({ status: 'skipped', reason: 'permission' });
  try {
    const existing = await api.listTasks(accessToken, listId, { maxResults: 100, showCompleted: true });
    const hit = findTokenTask(existing, token.id);
    if (hit) return save({ status: 'created', taskId: hit.id || '', title: hit.title || '', existing: true });
    const { title, notes } = buildTokenTask(token);
    const created = await api.createTask(accessToken, { title, notes, due: token.date }, listId);
    return save({ status: 'created', taskId: (created && created.id) || '', title });
  } catch (err) {
    return save({ status: 'skipped', reason: String((err && err.message) || err || 'error') });
  }
}
