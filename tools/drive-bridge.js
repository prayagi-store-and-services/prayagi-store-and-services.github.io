/* Google Drive Picker + Save-to-Drive bridge for Prayagi CSC Tools (/tools/).
 * Picks images/PDFs from Google Drive into any tool's <input type="file"> via
 * DataTransfer, and saves processed tool outputs directly into the
 * "Prayagi Customer Docs" folder in Drive. Access token stays strictly in memory.
 */
import { googleSignIn, getWorkspaceToken, requestWorkspaceAccess, watchAuthState, clearAccessToken } from '../firebase/core.js';
import { openDrivePicker, downloadDriveFileBlob, uploadDriveFile } from '../firebase/workspace.js';
import { getLang, mountLangToggle, createGoogleSignInButton, el, fmtBytes } from '../firebase/ui.js';

const TARGETS = [
  { tool: 'photo-resize', inputId: 'pr-file', hi: 'फ़ोटो रीसाइज़ (KB सहित)', en: 'Photo Resize (with KB)', mime: 'image/jpeg,image/png,image/webp' },
  { tool: 'sign-resize', inputId: 'sr-file', hi: 'सिग्नेचर / अंगूठा रीसाइज़र', en: 'Signature / Thumb Resize', mime: 'image/jpeg,image/png,image/webp' },
  { tool: 'photo-sign', inputId: 'ps-photo', hi: 'फ़ोटो + सिग्नेचर (फ़ोटो)', en: 'Photo + Sign (Photo)', mime: 'image/jpeg,image/png,image/webp' },
  { tool: 'photo-sign', inputId: 'ps-sign', hi: 'फ़ोटो + सिग्नेचर (साइन)', en: 'Photo + Sign (Signature)', mime: 'image/jpeg,image/png,image/webp' },
  { tool: 'img-pdf', inputId: 'ip-files', hi: 'JPG / PNG से PDF', en: 'JPG / PNG to PDF', mime: 'image/jpeg,image/png,image/webp' },
  { tool: 'pdf-merge', inputId: 'pm-files', hi: 'PDF जोड़ें (मर्ज)', en: 'PDF Merge', mime: 'application/pdf' },
  { tool: 'pdf-split', inputId: 'pf-file', hi: 'PDF अलग करें (स्प्लिट)', en: 'PDF Split', mime: 'application/pdf' },
  { tool: 'id-card', inputId: 'ic-front', hi: 'ID कार्ड प्रिंट (सामने)', en: 'ID Card Print (Front)', mime: 'image/jpeg,image/png,image/webp' },
  { tool: 'id-card', inputId: 'ic-back', hi: 'ID कार्ड प्रिंट (पीछे)', en: 'ID Card Print (Back)', mime: 'image/jpeg,image/png,image/webp' },
  { tool: 'photo-sheet', inputId: 'ph-file', hi: 'पासपोर्ट फोटो शीट', en: 'Passport Photo Sheet', mime: 'image/jpeg,image/png,image/webp' },
  { tool: 'photo-4x6', inputId: 'p6-file', hi: '4×6 फोटो प्रिंट', en: '4×6 Photo Print', mime: 'image/jpeg,image/png,image/webp' },
  { tool: 'photo-name', inputId: 'pn-file', hi: 'फोटो पर नाम और तारीख', en: 'Photo Name & Date', mime: 'image/jpeg,image/png,image/webp' },
];

const COPY = {
  hi: {
    title: 'Google Drive से फ़ाइल चुनें या सेव करें (वैकल्पिक)',
    desc: 'ग्राहक के फ़ोटो/PDF Drive से टूल में लाएँ और तैयार फ़ाइल सीधे “Prayagi Customer Docs” फ़ोल्डर में सेव करें।',
    pickBtn: 'Drive से चुनें',
    saveBtn: 'Drive में सेव करें',
    reconnectBtn: 'Google Drive कनेक्ट करें',
    targetLabel: 'किस टूल में भेजें:',
    statusSignedOut: 'Drive से फ़ाइल लेने/सेव करने के लिए Google कनेक्ट करें (या सीधे डिवाइस से चुनें)।',
    statusReady: 'Google Drive तैयार है। “Prayagi Customer Docs” फ़ोल्डर से जुड़ चुका है।',
    statusNeedToken: 'Drive के लिए Google की अनुमति चाहिए — नीचे “Google Drive कनेक्ट करें” दबाएँ।',
    statusLoading: 'फ़ाइल डाउनलोड होकर टूल में लग रही है…',
    statusSaving: '“Prayagi Customer Docs” फ़ोल्डर में सेव हो रही है…',
    statusSaved: (name) => `Drive में सेव हो गई: ${name} (Prayagi Customer Docs)`,
    statusNoOutput: 'पहले किसी टूल में फ़ोटो/PDF तैयार करें (डाउनलोड लिंक बनने के बाद यहाँ से सेव करें)।',
    statusAttached: (name, size, target) => `लग गई: ${name} (${size}) → ${target}`,
    statusErr: (msg) => `त्रुटि: ${msg}`,
    openTool: 'टूल खुल गया है।',
    openInDrive: 'Drive में देखें →',
    unsupportedGoogleDoc: 'कृपया इमेज या PDF फ़ाइल चुनें (Google Doc को पहले PDF में एक्सपोर्ट करें)।',
  },
  en: {
    title: 'Pick from or Save to Google Drive (Optional)',
    desc: 'Load customer photos/PDFs from Drive into any tool and save processed outputs straight into “Prayagi Customer Docs”.',
    pickBtn: 'Pick from Drive',
    saveBtn: 'Save to Drive',
    reconnectBtn: 'Connect Google Drive',
    targetLabel: 'Attach to tool:',
    statusSignedOut: 'Connect Google to pick or save Drive files (or use files from your device).',
    statusReady: 'Google Drive ready — saving directly to “Prayagi Customer Docs”.',
    statusNeedToken: 'Drive needs Google permission — tap “Connect Google Drive” below.',
    statusLoading: 'Downloading file and attaching to tool…',
    statusSaving: 'Saving output to “Prayagi Customer Docs”…',
    statusSaved: (name) => `Saved to Drive: ${name} (Prayagi Customer Docs)`,
    statusNoOutput: 'Generate a photo or PDF in any tool first, then click Save to Drive.',
    statusAttached: (name, size, target) => `Attached: ${name} (${size}) → ${target}`,
    statusErr: (msg) => `Error: ${msg}`,
    openTool: 'Tool opened.',
    openInDrive: 'Open in Drive →',
    unsupportedGoogleDoc: 'Please select an image or PDF file (export Google Docs to PDF first).',
  },
};

let currentUser = null;
let selectedInputId = TARGETS[0].inputId;

function t() {
  return COPY[getLang()];
}

function setStatus(msg, tone = '', linkUrl = '') {
  const node = document.getElementById('db-status');
  if (!node) return;
  node.replaceChildren(document.createTextNode(msg));
  if (linkUrl && /^https:\/\//i.test(linkUrl)) {
    node.appendChild(document.createTextNode(' '));
    const a = document.createElement('a');
    a.href = linkUrl;
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    a.textContent = t().openInDrive;
    a.style.fontWeight = '700';
    node.appendChild(a);
  }
  node.className = 'db-status' + (tone ? ' ' + tone : '');
}

function syncTargetFromHash() {
  const hash = (window.location.hash || '').replace(/^#/, '');
  const match = TARGETS.find((item) => item.tool === hash);
  if (match) {
    selectedInputId = match.inputId;
    const sel = document.getElementById('db-target');
    if (sel) sel.value = selectedInputId;
  }
}

function attachBlobToInput(inputEl, file) {
  const dt = new DataTransfer();
  dt.items.add(file);
  inputEl.files = dt.files;
  inputEl.dispatchEvent(new Event('change', { bubbles: true }));
}

function openTargetTool(toolId) {
  if (!toolId) return;
  if (window.location.hash !== '#' + toolId) {
    window.location.hash = '#' + toolId;
  }
  const elTool = document.getElementById(toolId);
  if (elTool) elTool.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

function findLatestOutputFile() {
  const activeTool = document.querySelector('.tool.is-open');
  const scope = activeTool || document;
  const links = [...scope.querySelectorAll('a[download][href^="blob:"]')];
  if (links.length) {
    const a = links[links.length - 1];
    return { kind: 'blobUrl', url: a.href, name: a.getAttribute('download') || 'prayagi-output' };
  }
  const canvas = scope.querySelector('.preview canvas');
  if (canvas && typeof canvas.toBlob === 'function') {
    return { kind: 'canvas', canvas, name: `${activeTool?.id || 'prayagi-tool'}.jpg` };
  }
  return null;
}

async function handleSaveOutput() {
  const token = getWorkspaceToken();
  if (!token) {
    setStatus(t().statusNeedToken, 'err');
    await handleConnect();
    return;
  }
  const out = findLatestOutputFile();
  if (!out) {
    setStatus(t().statusNoOutput, 'err');
    return;
  }
  setStatus(t().statusSaving);
  try {
    let file = null;
    if (out.kind === 'blobUrl') {
      const res = await fetch(out.url);
      const blob = await res.blob();
      file = new File([blob], out.name, { type: blob.type || 'application/octet-stream' });
    } else if (out.kind === 'canvas') {
      const blob = await new Promise((resolve) => out.canvas.toBlob(resolve, 'image/jpeg', 0.92));
      if (!blob) throw new Error('Could not export image.');
      file = new File([blob], out.name, { type: 'image/jpeg' });
    }
    /* Upload guard: check the real type and store under a fresh random name. */
    const safe = await UploadGuard.prepare(file, { allow: ['image', 'pdf', 'text'], reencode: false, prefix: 'out' },
      (m) => setStatus(m, 'err'));
    if (!safe) return;
    const uploaded = await uploadDriveFile(token, safe, { name: safe.name, useAppFolder: true });
    setStatus(t().statusSaved(uploaded.name || safe.name), 'ok', uploaded.webViewLink || '');
  } catch (err) {
    if (err && err.status === 401) {
      clearAccessToken();
      render();
      setStatus(t().statusNeedToken, 'err');
    } else {
      setStatus(t().statusErr(err?.message || 'Upload failed'), 'err');
    }
  }
}

async function handlePick() {
  const token = getWorkspaceToken();
  if (!token) {
    setStatus(t().statusNeedToken, 'err');
    await handleConnect();
    return;
  }
  const target = TARGETS.find((item) => item.inputId === selectedInputId) || TARGETS[0];
  try {
    await openDrivePicker(
      token,
      async (picked) => {
        if (!picked || !picked.id) return;
        if (String(picked.mimeType || '').startsWith('application/vnd.google-apps.')) {
          setStatus(t().unsupportedGoogleDoc, 'err');
          return;
        }
        setStatus(t().statusLoading);
        try {
          const blob = await downloadDriveFileBlob(token, picked.id);
          const mimeType = picked.mimeType || blob.type || 'application/octet-stream';
          const fileName = picked.name || (mimeType === 'application/pdf' ? 'drive-file.pdf' : 'drive-image.jpg');
          const file = new File([blob], fileName, { type: mimeType });
          /* Upload guard: a file picked from Drive is still an unknown file. */
          const ok = await UploadGuard.checkFile(file, { allow: ['image', 'pdf'] }, (m) => setStatus(t().statusErr(m), 'err'));
          if (!ok) return;
          const inputEl = document.getElementById(target.inputId);
          if (!inputEl) {
            setStatus(t().statusErr('Target tool input not found.'), 'err');
            return;
          }
          attachBlobToInput(inputEl, file);
          openTargetTool(target.tool);
          const targetLabel = getLang() === 'en' ? target.en : target.hi;
          setStatus(t().statusAttached(fileName, fmtBytes(file.size), targetLabel) + ' · ' + t().openTool, 'ok');
        } catch (err) {
          if (err && err.status === 401) {
            clearAccessToken();
            render();
            setStatus(t().statusNeedToken, 'err');
          } else {
            setStatus(t().statusErr(err?.message || 'Download failed'), 'err');
          }
        }
      },
      { mimeTypes: target.mime, multiSelect: false }
    );
  } catch (err) {
    if (err && err.status === 401) {
      clearAccessToken();
      render();
      setStatus(t().statusNeedToken, 'err');
    } else {
      setStatus(t().statusErr(err?.message || 'Picker failed'), 'err');
    }
  }
}

async function handleConnect() {
  try {
    if (!currentUser) {
      const res = await googleSignIn();
      currentUser = res.user;
    }
    await requestWorkspaceAccess();
    render();
    setStatus(t().statusReady, 'ok');
  } catch (err) {
    if (err && err.code === 'auth/popup-closed-by-user') return;
    setStatus(t().statusErr(err?.message || 'Sign-in cancelled'), 'err');
  }
}

function render() {
  const root = document.getElementById('drive-bridge');
  if (!root) return;
  const lang = getLang();
  const c = t();
  const token = getWorkspaceToken();

  root.replaceChildren();

  const head = el('div', '', 'db-head');
  const copy = el('div', '', 'db-copy');
  copy.append(el('strong', c.title), el('p', c.desc));
  const langSlot = el('div');
  mountLangToggle(langSlot, () => render());
  head.append(copy, langSlot);

  const controls = el('div', '', 'db-controls');
  const label = el('label', c.targetLabel, 'db-label');
  label.htmlFor = 'db-target';
  const select = document.createElement('select');
  select.id = 'db-target';
  select.className = 'db-select';
  for (const item of TARGETS) {
    const opt = document.createElement('option');
    opt.value = item.inputId;
    opt.textContent = lang === 'en' ? item.en : item.hi;
    if (item.inputId === selectedInputId) opt.selected = true;
    select.appendChild(opt);
  }
  select.addEventListener('change', () => {
    selectedInputId = select.value;
  });

  controls.append(label, select);

  if (currentUser && token) {
    const pickBtn = el('button', c.pickBtn, 'btn btn-primary btn-sm');
    pickBtn.type = 'button';
    pickBtn.addEventListener('click', handlePick);

    const saveBtn = el('button', c.saveBtn, 'btn btn-teal btn-sm');
    saveBtn.type = 'button';
    saveBtn.id = 'db-save-output';
    saveBtn.addEventListener('click', handleSaveOutput);

    controls.append(pickBtn, saveBtn);
  } else {
    controls.appendChild(createGoogleSignInButton(c.reconnectBtn, handleConnect));
  }

  const status = el('div', '', 'db-status');
  status.id = 'db-status';
  if (!currentUser) status.textContent = c.statusSignedOut;
  else if (!token) status.textContent = c.statusNeedToken;
  else status.textContent = c.statusReady;

  root.append(head, controls, status);
}

function init() {
  syncTargetFromHash();
  window.addEventListener('hashchange', syncTargetFromHash);
  render();

  watchAuthState((state) => {
    currentUser = state.user;
    render();
  }).catch(() => {
    setStatus(t().statusSignedOut);
  });
}

init();
