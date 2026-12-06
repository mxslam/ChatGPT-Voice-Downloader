const STRINGS = {
  'button.download': 'Download voice',
  'toast.error': 'Download failed',
};

const t = (key) => STRINGS[key] || key;

const VOICE_STORAGE_KEY = 'chatgpt-voice-reader-voice';
const BUTTON_ATTR = 'data-cvr-btn';

let selectedVoice = 'ember';
let tokenCache = { value: null, expiresAt: 0 };

const ICON_DOWNLOAD = `
  <svg aria-hidden="true" class="icon-xs" width="20" height="20" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
    <path d="M12 4v11m0 0-4.5-4.5M12 15l4.5-4.5M5 19h14" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
  </svg>`;

const ICON_SPINNER = `
  <svg aria-hidden="true" class="icon-xs cvr-spin" width="20" height="20" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
    <path d="M12 3a9 9 0 1 0 9 9" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>
  </svg>`;

const restoreVoice = () => {
  try {
    const saved = JSON.parse(localStorage.getItem(VOICE_STORAGE_KEY) || 'null');
    if (saved?.name) selectedVoice = saved.name;
  } catch {}
  chrome.storage?.local?.get?.('voice', (data) => {
    if (data?.voice) selectedVoice = data.voice;
  });
};

const injectStyles = () => {
  if (document.getElementById('cvr-styles')) return;
  const style = document.createElement('style');
  style.id = 'cvr-styles';
  style.textContent = `
    .cvr-toolbar{display:flex;align-items:center;gap:8px;margin:8px 0}
    .cvr-btn{display:inline-flex;align-items:center;justify-content:center;color:inherit;cursor:pointer;
      transition:transform 420ms cubic-bezier(.34,1.56,.64,1),background-color 260ms cubic-bezier(.22,1,.36,1)}
    .cvr-btn.cvr-fallback{width:32px;height:32px;border-radius:999px;border:0;background:transparent}
    .cvr-btn.cvr-fallback:hover{background:rgba(127,127,127,.15)}
    .cvr-btn:active{transform:scale(.88)}
    .cvr-btn[data-busy="1"]{pointer-events:none;opacity:.7}
    .cvr-spin{animation:cvr-rotate 900ms cubic-bezier(.45,.05,.55,.95) infinite}
    @keyframes cvr-rotate{to{transform:rotate(360deg)}}
    .cvr-toast{position:fixed;left:50%;bottom:96px;z-index:2147483647;display:flex;align-items:center;gap:8px;
      padding:10px 16px;border-radius:999px;background:#202123;color:#fff;font:500 13px/1.3 system-ui,sans-serif;
      box-shadow:0 8px 28px rgba(0,0,0,.25);opacity:0;transform:translate(-50%,16px) scale(.96);
      transition:opacity 360ms cubic-bezier(.22,1,.36,1),transform 520ms cubic-bezier(.34,1.56,.64,1)}
    .cvr-toast[data-visible="1"]{opacity:1;transform:translate(-50%,0) scale(1)}
  `;
  document.head.appendChild(style);
};

const showToast = (message) => {
  const toast = document.createElement('div');
  toast.className = 'cvr-toast';
  toast.setAttribute('role', 'status');
  toast.textContent = message;
  document.body.appendChild(toast);
  requestAnimationFrame(() => requestAnimationFrame(() => (toast.dataset.visible = '1')));
  setTimeout(() => {
    toast.dataset.visible = '0';
    setTimeout(() => toast.remove(), 600);
  }, 3500);
};

const getAccessToken = async () => {
  const now = Date.now();
  if (tokenCache.value && now < tokenCache.expiresAt) return tokenCache.value;

  const res = await fetch(`${location.origin}/api/auth/session`, { credentials: 'include' });
  if (!res.ok) throw new Error(`session HTTP ${res.status}`);

  const data = await res.json();
  if (!data?.accessToken) throw new Error('accessToken missing');

  tokenCache = {
    value: data.accessToken,
    expiresAt: data.expires ? Date.parse(data.expires) - 60_000 : now + 5 * 60_000,
  };
  return tokenCache.value;
};

const getConversationId = () => {
  const match = location.pathname.match(/\/u?c\/([a-f0-9-]+)/i);
  if (match) return match[1];
  const el = document.querySelector(
    '[data-conversation-id], [data-chatgpt-selection-conversation-id], [data-chatgpt-conversation-selection-target]'
  );
  return (
    el?.getAttribute('data-conversation-id') ||
    el?.getAttribute('data-chatgpt-selection-conversation-id') ||
    el?.getAttribute('data-chatgpt-conversation-selection-target') ||
    null
  );
};

const getDeviceId = () => {
  try {
    const fromStorage = localStorage.getItem('oai-device-id') || localStorage.getItem('OAI-Device-Id');
    if (fromStorage) return fromStorage.replace(/^"|"$/g, '');
  } catch {}
  return document.cookie.match(/(?:^|;\s*)oai-did=([^;]+)/)?.[1] || null;
};

const fetchAudioBlob = async (conversationId, messageId, voice) => {
  const token = await getAccessToken();
  const params = new URLSearchParams({
    message_id: messageId,
    conversation_id: conversationId || '',
    voice: voice || 'ember',
    format: 'aac',
  });

  const headers = { Authorization: `Bearer ${token}`, Accept: 'audio/aac, */*' };
  const deviceId = getDeviceId();
  if (deviceId) headers['OAI-Device-Id'] = deviceId;

  const res = await fetch(`${location.origin}/backend-api/synthesize?${params}`, {
    credentials: 'include',
    headers,
    cache: 'no-store',
  });
  if (!res.ok) throw new Error(`synthesize HTTP ${res.status}`);

  const blob = await res.blob();
  if (!blob?.size) throw new Error('empty audio');
  return blob;
};

const saveBlob = (blob, filename) => {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
};

const findAssistantTurns = () => {
  const turns = new Map();

  document.querySelectorAll('li[data-message-role="assistant"]').forEach((el) => {
    if (el.id) turns.set(el, { messageId: el.id, complete: el.hasAttribute('data-message-complete') });
  });

  document.querySelectorAll('[data-chatgpt-assistant-response]').forEach((el) => {
    const turn = el.closest('[data-talvt-turn-state]') || el.parentElement?.parentElement;
    if (!turn) return;
    if (turns.get(turn)?.final && !el.hasAttribute('data-final-response')) return;

    const messageId =
      el.querySelector('[data-response-body]')?.getAttribute('data-response-body') ||
      el.querySelector('[data-chatgpt-selection-message-id]')?.getAttribute('data-chatgpt-selection-message-id') ||
      (el.getAttribute('data-chatgpt-search-message-ids') || '').trim().split(/\s+/).pop();
    const bar = [...turn.querySelectorAll('.turn-action-controls')]
      .filter((node) => !node.closest('[data-accepted-prompt-id], [data-user-message-bubble]'))
      .pop();
    const state = turn.getAttribute('data-talvt-turn-state');

    turns.set(turn, {
      messageId,
      final: el.hasAttribute('data-final-response'),
      actionsBar: bar?.querySelector('button')?.parentElement || null,
      complete: state ? state === 'complete' : true,
    });
  });

  document.querySelectorAll('[data-message-author-role="assistant"][data-message-id]').forEach((el) => {
    const container =
      el.closest('article') || el.closest('[data-testid^="conversation-turn"]') || el.parentElement || el;
    if (!turns.has(container)) {
      turns.set(container, { messageId: el.getAttribute('data-message-id'), complete: true });
    }
  });

  return turns;
};

const findActionsBar = (turnEl) =>
  turnEl.querySelector('[data-assistant-message-actions], [data-message-actions]') ||
  turnEl.querySelector('[data-testid="copy-turn-action-button"]')?.parentElement ||
  null;

const createButton = (referenceButton, getMessageId) => {
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.setAttribute(BUTTON_ATTR, '1');
  btn.setAttribute('aria-label', t('button.download'));
  btn.title = t('button.download');

  if (referenceButton) {
    btn.className = `${referenceButton.className} cvr-btn`;
    ['data-icon-only', 'data-icon-position', 'data-icon-shape', 'data-radius', 'data-size', 'data-variant']
      .filter((name) => referenceButton.hasAttribute(name))
      .forEach((name) => btn.setAttribute(name, referenceButton.getAttribute(name)));
  } else {
    btn.className = 'cvr-btn cvr-fallback';
  }
  btn.innerHTML = ICON_DOWNLOAD;

  btn.addEventListener('click', async (event) => {
    event.preventDefault();
    event.stopPropagation();
    if (btn.dataset.busy === '1') return;

    btn.dataset.busy = '1';
    btn.innerHTML = ICON_SPINNER;
    try {
      const blob = await fetchAudioBlob(getConversationId(), getMessageId(), selectedVoice);
      saveBlob(blob, `chatgpt-${selectedVoice}-${Date.now()}.aac`);
    } catch (err) {
      console.error('[CVR]', err);
      showToast(`${t('toast.error')} (${err.message})`);
    } finally {
      btn.dataset.busy = '0';
      btn.innerHTML = ICON_DOWNLOAD;
    }
  });

  return btn;
};

const injectButton = (turnEl, info) => {
  if (!info.complete || !info.messageId) return;
  if (turnEl.querySelector(`[${BUTTON_ATTR}]`)) return;

  const getMessageId = () => turnEl.id || info.messageId;
  const actionsBar = info.actionsBar || findActionsBar(turnEl);

  if (actionsBar) {
    const reference = actionsBar.querySelector('button[aria-pressed]') || actionsBar.querySelector('button');
    const btn = createButton(reference, getMessageId);
    if (reference) reference.insertAdjacentElement('afterend', btn);
    else actionsBar.appendChild(btn);
    return;
  }

  const anchor = turnEl.querySelector('.markdown, .prose');
  if (!anchor) return;
  const toolbar = document.createElement('div');
  toolbar.className = 'cvr-toolbar';
  toolbar.appendChild(createButton(null, getMessageId));
  anchor.insertAdjacentElement('afterend', toolbar);
};

const scanAndInject = () => {
  findAssistantTurns().forEach((info, turnEl) => {
    try {
      injectButton(turnEl, info);
    } catch (err) {
      console.error('[CVR] inject', err);
    }
  });
};

const scheduleScan = (() => {
  let pending = false;
  return () => {
    if (pending) return;
    pending = true;
    requestAnimationFrame(() => {
      pending = false;
      scanAndInject();
    });
  };
})();

const start = () => {
  document.documentElement.setAttribute('data-cvr-version', chrome.runtime?.getManifest?.()?.version || 'unknown');
  restoreVoice();
  injectStyles();
  scanAndInject();
  new MutationObserver(scheduleScan).observe(document.body, {
    childList: true,
    subtree: true,
    attributes: true,
    attributeFilter: ['data-message-complete', 'data-talvt-turn-state'],
  });
  setInterval(scanAndInject, 2000);
};

chrome.runtime?.onMessage?.addListener?.((req) => {
  if (req.action === 'voiceUpdated' && req.voice) selectedVoice = req.voice;
});

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', start);
} else {
  start();
}
