/* common.js - helpers shared by both portals (API calls, escaping, formatting, toasts, draft persistence) */
const TOKEN_KEY = 'CasaBatangueño_token';
const CUSTOMER_TOKEN_KEY = 'CasaBatangueño_customer_token';
const AUTH_DRAFT_KEY = 'CasaBatangueño_auth_draft';
const APPLY_DRAFT_KEY = 'CasaBatangueño_apply_draft';
const SEARCH_DRAFT_KEY = 'CasaBatangueño_search_state';
const CUSTOMER_SECTION_KEY = 'CasaBatangueño_customer_section';
const CUSTOMER_PROFILE_DRAFT_KEY = 'CasaBatangueño_customer_profile_draft';
const OWNER_SECTION_KEY = 'CasaBatangueño_owner_section';
const OWNER_RANGE_KEY = 'CasaBatangueño_owner_range';
const OWNER_TABLE_KEY = 'CasaBatangueño_owner_table';
const OWNER_FORM_DRAFT_KEY = 'CasaBatangueño_owner_form_draft';

function readStore(key, fallback = null) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

function writeStore(key, value) {
  try {
    if (value === null || value === undefined) localStorage.removeItem(key);
    else localStorage.setItem(key, JSON.stringify(value));
  } catch {}
}

function readSession(key, fallback = null) {
  try {
    const raw = sessionStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

function writeSession(key, value) {
  try {
    if (value === null || value === undefined) sessionStorage.removeItem(key);
    else sessionStorage.setItem(key, JSON.stringify(value));
  } catch {}
}

const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const money = (n) => '₱' + Number(n || 0).toLocaleString('en-PH', { maximumFractionDigits: 0 });
const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

async function api(path, { method = 'GET', body, tokenKey = TOKEN_KEY } = {}) {
  const headers = { 'Content-Type': 'application/json' };
  const token = tokenKey ? localStorage.getItem(tokenKey) : null;
  if (token) headers.Authorization = 'Bearer ' + token;
  const res = await fetch('/api' + path, { method, headers, body: body ? JSON.stringify(body) : undefined });
  const data = await res.json().catch(() => ({}));
  if (res.status === 401 && token && typeof onSessionExpired === 'function') onSessionExpired();
  if (res.status === 403) {
    const msg = data.error && data.error !== 'You do not have permission for this action.'
      ? data.error
      : 'Your role does not have permission for this action.';
    toast(msg, true);
    const err = new Error(msg);
    err.handled = true;
    throw err;
  }
  if (!res.ok) throw new Error(data.error || 'Request failed (' + res.status + ')');
  return data;
}

function toast(msg, isError = false) {
  const t = document.createElement('div');
  t.className = 'toast' + (isError ? ' err' : '');
  t.textContent = msg;
  document.body.appendChild(t);
  setTimeout(() => t.remove(), 3200);
}

/** Opens a modal with the given inner HTML; returns the backdrop element. */
function openModal(html, small = false) {
  const bg = document.createElement('div');
  bg.className = 'modal-bg';
  bg.innerHTML = `<div class="modal ${small ? 'sm' : ''}" role="dialog" aria-modal="true">${html}</div>`;
  bg.addEventListener('mousedown', (e) => { if (e.target === bg) bg.remove(); });
  bg.addEventListener('click', (e) => { if (e.target.closest('[data-close]')) bg.remove(); });
  document.body.appendChild(bg);
  return bg;
}
const statusClass = (s) => ({ Paid: 'b-ok', Active: 'b-ok', Available: 'b-ok', Approved: 'b-ok', Completed: 'b-ok', Partial: 'b-warn', Pending: 'b-warn', Reserved: 'b-info', Overdue: 'b-bad', Rejected: 'b-bad', Maintenance: 'b-bad', Cancelled: 'b-bad', Occupied: 'b-info' }[s] || '');
const badge = (s) => `<span class="badge ${statusClass(s)}">${esc(s)}</span>`;

function enhancePasswordInputs(root = document) {
  if (!root || !root.querySelectorAll) return;
  root.querySelectorAll('input[type="password"]').forEach((input) => {
    if (input.closest('.pw-wrap')) return;
    const wrap = document.createElement('div');
    wrap.className = 'pw-wrap';
    input.parentNode.insertBefore(wrap, input);
    wrap.appendChild(input);
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'pw-toggle';
    btn.textContent = 'Show';
    btn.setAttribute('aria-label', 'Show password');
    btn.setAttribute('aria-pressed', 'false');
    btn.onclick = () => {
      const showing = input.type === 'text';
      input.type = showing ? 'password' : 'text';
      btn.textContent = showing ? 'Show' : 'Hide';
      btn.setAttribute('aria-label', showing ? 'Show password' : 'Hide password');
      btn.setAttribute('aria-pressed', String(!showing));
    };
    wrap.appendChild(btn);
  });
}

if (typeof document !== 'undefined') {
  const startPwObserver = () => {
    enhancePasswordInputs(document);
    if (document.body && typeof MutationObserver !== 'undefined') {
      new MutationObserver(() => enhancePasswordInputs(document.body))
        .observe(document.body, { childList: true, subtree: true });
    }
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', startPwObserver);
  else startPwObserver();
}

let _fbPromise = null;
async function loadFirebaseAuth() {
  if (!_fbPromise) {
    _fbPromise = (async () => {
      const cfg = await api('/auth/firebase-config', { tokenKey: null });
      const [fbApp, fbAuth] = await Promise.all([
        import('https://www.gstatic.com/firebasejs/11.6.0/firebase-app.js'),
        import('https://www.gstatic.com/firebasejs/11.6.0/firebase-auth.js'),
      ]);
      const app = fbApp.getApps().length ? fbApp.getApp() : fbApp.initializeApp(cfg);
      const auth = fbAuth.getAuth(app);
      return { auth, fbAuth };
    })().catch((err) => {
      _fbPromise = null;
      throw err;
    });
  }
  return _fbPromise;
}

function googleLoginButtonHtml(label = 'Continue with Google') {
  return `<button type="button" class="gsi-material-button" data-google-login>
    <span class="gsi-material-button-icon" aria-hidden="true">
      <svg viewBox="0 0 48 48" width="18" height="18" style="display:block">
        <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"/>
        <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"/>
        <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"/>
        <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"/>
      </svg>
    </span>
    <span>${esc(label)}</span>
  </button>`;
}

async function signInWithGoogle() {
  const { auth, fbAuth } = await loadFirebaseAuth();
  const provider = new fbAuth.GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });
  try {
    const result = await fbAuth.signInWithPopup(auth, provider);
    const idToken = await result.user.getIdToken();
    return await api('/auth/google', { method: 'POST', body: { idToken }, tokenKey: null });
  } catch (err) {
    const code = err?.code || '';
    if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
      throw new Error('Google sign-in was cancelled.');
    }
    if (code === 'auth/popup-blocked') {
      throw new Error('Please allow pop-ups in your browser to sign in with Google.');
    }
    throw err;
  }
}

async function firebaseSignOut() {
  if (!_fbPromise) return;
  try {
    const { auth, fbAuth } = await _fbPromise;
    await fbAuth.signOut(auth);
  } catch {}
}

function bindGoogleLogin(root, onSuccess) {
  const btn = root && root.querySelector('[data-google-login]');
  if (!btn) return;
  const labelEl = btn.querySelector('span:last-child');
  const originalText = labelEl ? labelEl.textContent : 'Continue with Google';
  btn.onclick = async () => {
    btn.disabled = true;
    if (labelEl) labelEl.textContent = 'Signing in…';
    try {
      const res = await signInWithGoogle();
      await onSuccess(res);
    } catch (err) {
      if (!err?.handled) toast(err.message || 'Google sign-in failed.', true);
    } finally {
      if (btn.isConnected) {
        btn.disabled = false;
        if (labelEl) labelEl.textContent = originalText;
      }
    }
  };
}

const DEFAULT_AVATAR = '/assets/aistudio/image_20c07129.png';

function avatarHtml(u, extraClass = '') {
  const raw = typeof u?.avatarUrl === 'string' ? u.avatarUrl.trim() : '';
  const src = /^https:\/\//i.test(raw) || raw.startsWith('/') ? raw : DEFAULT_AVATAR;
  const cls = ['user-avatar', extraClass].filter(Boolean).join(' ');
  return `<img class="${cls}" src="${esc(src)}" alt="" referrerpolicy="no-referrer" onerror="this.onerror=null;this.src='${DEFAULT_AVATAR}'">`;
}
