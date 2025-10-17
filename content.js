/**
 * ChatGPT Voice Reader — content.js
 * - Récupère l'accessToken via /api/auth/session (cookies inclus)
 * - Appelle /backend-api/synthesize avec Authorization: Bearer <token> + credentials: 'include'
 * - Injecte un bouton "Download voice" sous chaque message assistant et télécharge en .aac
 */

let selectedVoice = 'ember';

// Cache token
let _token = null;
let _tokenExp = 0;

// ===== Boot =====
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', start);
} else {
  start();
}

function start() {
  restoreVoice();
  injectStyles();
  scanAndInject();
  observeTurns();
  setInterval(scanAndInject, 1500);
}

// ===== Voice =====
function restoreVoice() {
  try {
    const saved = localStorage.getItem('chatgpt-voice-reader-voice');
    if (saved) {
      const v = JSON.parse(saved);
      if (v && v.name) selectedVoice = v.name;
    }
  } catch {}
}

chrome.runtime?.onMessage?.addListener?.((req) => {
  if (req.action === 'voiceUpdated' && req.voice) {
    selectedVoice = req.voice;
  }
});

// ===== Styles =====
function injectStyles() {
  const css = `
    .cvr-toolbar{display:flex;align-items:center;gap:8px;margin:8px 0}
    .cvr-btn{display:inline-flex;align-items:center;justify-content:center;
      width:30px;height:30px;border-radius:8px;border:0;background:transparent;cursor:pointer}
    .cvr-btn:hover{background:rgba(0,0,0,0.06)}
    .cvr-btn svg{width:24px;height:24px}
  `;
  const style = document.createElement('style');
  style.textContent = css;
  document.head.appendChild(style);
}

// ===== Token =====
async function getAccessToken() {
  const now = Date.now();
  if (_token && now < _tokenExp) return _token;

  const res = await fetch(`${location.origin}/api/auth/session`, {
    method: 'GET',
    credentials: 'include',
  });
  if (!res.ok) throw new Error(`session HTTP ${res.status}`);

  const data = await res.json();
  const token = data?.accessToken;
  const expMs = data?.expires ? Date.parse(data.expires) - 60_000 : now + 5 * 60_000;
  if (!token) throw new Error('accessToken absent');

  _token = token;
  _tokenExp = expMs;
  return _token;
}

// ===== Assistant turn detection =====
function findAssistantTurns(root = document) {
  const nodes = [];
  root.querySelectorAll('[data-message-author-role="assistant"]').forEach((n) => {
    const withId = n.closest('[data-message-id]') || n.querySelector('[data-message-id]') || n;
    nodes.push(withId);
  });
  root.querySelectorAll('[data-message-id]').forEach((n) => {
    const role = n.getAttribute('data-message-author-role');
    if (!role || role === 'assistant') nodes.push(n);
  });
  return Array.from(new Set(nodes));
}

function getMessageId(turnEl) {
  return (
    turnEl.getAttribute('data-message-id') ||
    turnEl.querySelector('[data-message-id]')?.getAttribute('data-message-id') ||
    cryptoUUID()
  );
}

function getConversationId() {
  const m = location.pathname.match(/\/c\/([a-f0-9-]+)/i);
  return m ? m[1] : null;
}

function cryptoUUID() {
  return (
    crypto?.randomUUID?.() ||
    'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
      const r = (crypto.getRandomValues(new Uint8Array(1))[0] & 15) | 0;
      const v = c === 'x' ? r : (r & 0x3) | 0x8;
      return v.toString(16);
    })
  );
}

// ===== Synthesis URL + fetch =====
function buildTtsUrl(conversationId, messageId, voice) {
  const qp = new URLSearchParams({
    message_id: messageId,
    conversation_id: conversationId || 'temp',
    voice: voice || 'ember',
  });
  return `${location.origin}/backend-api/synthesize?${qp.toString()}`;
}

function getHeaderIfAvailable(name) {
  if (name === 'OAI-Device-Id') {
    try {
      const ls = localStorage.getItem('oai-device-id') || localStorage.getItem('OAI-Device-Id');
      if (ls) return ls;
    } catch {}
  }
  if (name === 'OAI-Client-Version') {
    const meta = document.querySelector('meta[name="oai-client-version"]');
    if (meta?.content) return meta.content;
  }
  return null;
}

async function fetchAudioBlob(conversationId, messageId, voice) {
  const token = await getAccessToken();
  const url = buildTtsUrl(conversationId, messageId, voice);

  const extraHeaders = {};
  const devId = getHeaderIfAvailable('OAI-Device-Id');
  const cliVer = getHeaderIfAvailable('OAI-Client-Version');
  if (devId) extraHeaders['OAI-Device-Id'] = devId;
  if (cliVer) extraHeaders['OAI-Client-Version'] = cliVer;

  const res = await fetch(url, {
    method: 'GET',
    credentials: 'include',
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: 'audio/aac, */*',
      ...extraHeaders,
    },
    cache: 'no-store',
  });

  if (!res.ok) throw new Error(`synthesize HTTP ${res.status}`);
  const blob = await res.blob();
  if (!blob || !blob.size) throw new Error('audio vide');
  return blob;
}

// ===== Inject button =====
function scanAndInject(root = document) {
  const turns = findAssistantTurns(root);
  for (const turn of turns) injectButtonForTurn(turn);
}

function observeTurns() {
  const obs = new MutationObserver((muts) => {
    for (const mut of muts) {
      for (const node of mut.addedNodes) {
        if (node.nodeType !== 1) continue;
        scanAndInject(node);
      }
    }
  });
  obs.observe(document.body, { childList: true, subtree: true });
}

function injectButtonForTurn(turnEl) {
  if (!turnEl || turnEl.dataset.cvrInjected === '1') return;

  const anchor = turnEl.querySelector('.markdown, .prose') || turnEl;

  const toolbar = document.createElement('div');
  toolbar.className = 'cvr-toolbar';
  toolbar.dataset.cvrToolbar = '1';

  const btn = document.createElement('button');
  btn.className = 'cvr-btn';
  btn.title = 'Download voice';
  btn.setAttribute('aria-label', 'Download voice');
  btn.innerHTML = `
    <svg viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg"><path fill="currentColor" fill-rule="evenodd" clip-rule="evenodd"
      d="M19.71 13.29a1 1 0 0 0-1.42 0L13 18.59V3a1 1 0 0 0-2 0v15.59l-5.29-5.3a1 1 0 0 0-1.42 1.42l7 7a1 1 0 0 0 1.42 0l7-7a1 1 0 0 0 0-1.42Z"/></svg>
  `;

  btn.addEventListener('click', async (e) => {
    e.preventDefault();
    try {
      const msgId = getMessageId(turnEl);
      const convId = getConversationId();
      const blob = await fetchAudioBlob(convId, msgId, selectedVoice);

      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `chatgpt-${selectedVoice}-${Date.now()}.aac`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch (err) {
      console.error('[CVR] download error:', err);
      alert('Téléchargement impossible: ' + err.message);
    }
  });

  toolbar.appendChild(btn);

  if (anchor.nextSibling) {
    anchor.parentNode.insertBefore(toolbar, anchor.nextSibling);
  } else {
    anchor.appendChild(toolbar);
  }

  turnEl.dataset.cvrInjected = '1';
}
