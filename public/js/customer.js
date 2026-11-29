/* customer.js - customer authentication, applications, payments/receipts, and profile portal */
const app = $('#app');
let customer = null;
let apps = [];
let payments = [];
const _initSec = new URLSearchParams(location.search).get('section');
let section = ['applications', 'payments', 'profile'].includes(_initSec) ? _initSec : 'applications';
let authMode = 'login';

const cApi = (path, opts = {}) => api(path, { ...opts, tokenKey: CUSTOMER_TOKEN_KEY });
const showErr = (err) => { if (!err?.handled) toast(err.message, true); };

function onSessionExpired() {
  localStorage.removeItem(CUSTOMER_TOKEN_KEY);
  customer = null;
  showAuth('login', 'Session expired.');
}

// ---------- auth screen ----------
function showAuth(mode = authMode, msg = '') {
  authMode = mode;
  const isReg = authMode === 'register';
  app.innerHTML = `<div class="login-wrap"><div class="login">
    <a class="logo" href="/" style="display:block;margin-bottom:6px">Casa<span>Batangueño</span></a>
    <h2>${isReg ? 'Create Customer Account' : 'Customer Login'}</h2>
    <p class="muted">${esc(msg) || (isReg ? 'Register to track your rental applications and payments.' : 'Sign in to view your applications, payments, and profile.')}</p>
    <div class="auth-tabs" role="tablist">
      <button type="button" class="${!isReg ? 'on' : ''}" data-tab="login">Log in</button>
      <button type="button" class="${isReg ? 'on' : ''}" data-tab="register">Create account</button>
    </div>
    ${googleLoginButtonHtml(isReg ? 'Sign up with Google' : 'Sign in with Google')}
    <div class="auth-divider"><span>or</span></div>
    ${isReg ? `
    <form id="registerForm">
      <div class="field"><label>Full name</label><input name="fullName" placeholder="Juan A. Decastro" required autocomplete="name"></div>
      <div class="field"><label>Email address</label><input name="email" type="email" placeholder="@gmail.com" pattern=".+@gmail\\.com$" title="Please use a @gmail.com email address" required autocomplete="email"></div>
      <div class="field"><label>Phone (optional)</label><div class="phone-wrap"><span class="phone-prefix">+63</span><input name="phone" type="tel" inputmode="numeric" maxlength="12" placeholder="9** *** ****" autocomplete="tel-national"></div></div>
      <div class="field"><label>Password</label><input name="password" type="password" minlength="8" required autocomplete="new-password"></div>
      <div class="field"><label>Confirm password</label><input name="confirmPassword" type="password" minlength="8" required autocomplete="new-password"></div>
      <button class="btn" style="width:100%;justify-content:center">Create account</button>
    </form>` : `
    <form id="loginForm">
      <div class="field"><label>Email</label><input name="email" type="email" required autocomplete="username"></div>
      <div class="field"><label>Password</label><input name="password" type="password" required autocomplete="current-password"></div>
      <button class="btn" style="width:100%;justify-content:center">Log in</button>
      <details class="demo-box">
        <summary>Demo accounts</summary>
        <div class="demo-btns">
          <button type="button" data-fill="customer@gmail.com|Papi123!"><strong>Customer</strong><span>customer@gmail.com</span></button>
          <button type="button" data-fill="owner@casa-bat.com|Owner123!"><strong>Owner</strong><span>owner@casa-bat.com</span></button>
          <button type="button" data-fill="admin@casa-bat.com|Admin123!"><strong>Admin</strong><span>admin@casa-bat.com</span></button>
          <button type="button" data-fill="staff@casa-bat.com|Staff123!"><strong>Staff</strong><span>staff@casa-bat.com</span></button>
        </div>
      </details>
    </form>`}
    <div class="auth-links">
      <a href="/">← Back to public site</a>
    </div>
  </div></div>`;

  $$('[data-tab]').forEach((b) => (b.onclick = () => showAuth(b.dataset.tab)));
  bindGoogleLogin(app, async (r) => {
    if (r.user.role !== 'customer') {
      localStorage.removeItem(CUSTOMER_TOKEN_KEY);
      localStorage.setItem(TOKEN_KEY, r.token);
      location.href = '/owner.html';
      return;
    }
    localStorage.removeItem(TOKEN_KEY);
    localStorage.setItem(CUSTOMER_TOKEN_KEY, r.token);
    customer = r.user;
    await startPortal();
  });

  if (!isReg) {
    $$('[data-fill]').forEach((b) => (b.onclick = () => {
      const [e, p] = b.dataset.fill.split('|');
      $('[name=email]').value = e;
      $('[name=password]').value = p;
    }));
    $('#loginForm').onsubmit = async (e) => {
      e.preventDefault();
      try {
        const body = Object.fromEntries(new FormData(e.target));
        const r = await api('/auth/login', { method: 'POST', body, tokenKey: null });
        if (r.user.role !== 'customer') {
          localStorage.removeItem(CUSTOMER_TOKEN_KEY);
          localStorage.setItem(TOKEN_KEY, r.token);
          location.href = '/owner.html';
          return;
        }
        localStorage.removeItem(TOKEN_KEY);
        localStorage.setItem(CUSTOMER_TOKEN_KEY, r.token);
        customer = r.user;
        await startPortal();
      } catch (err) { showErr(err); }
    };
  } else {
    const phoneInput = $('#registerForm [name=phone]');
    if (phoneInput) {
      phoneInput.addEventListener('input', () => {
        let d = phoneInput.value.replace(/\D/g, '');
        if (d.startsWith('63') && d.length > 10) d = d.slice(2);
        if (d.startsWith('0')) d = d.slice(1);
        d = d.slice(0, 10);
        const parts = [d.slice(0, 3), d.slice(3, 6), d.slice(6, 10)].filter(Boolean);
        phoneInput.value = parts.join(' ');
      });
    }
    $('#registerForm').onsubmit = async (e) => {
      e.preventDefault();
      const body = Object.fromEntries(new FormData(e.target));
      const email = String(body.email || '').trim().toLowerCase();
      if (!email.endsWith('@gmail.com')) {
        return toast('Customers must register with a @gmail.com email address.', true);
      }
      const digits = String(body.phone || '').replace(/\D/g, '');
      if (digits && !/^9\d{9}$/.test(digits)) {
        return toast('Phone number must follow +63 9** *** **** format.', true);
      }
      const phone = digits ? `+63 ${digits.slice(0, 3)} ${digits.slice(3, 6)} ${digits.slice(6, 10)}` : '';
      if (body.password !== body.confirmPassword) {
        return toast('Passwords do not match.', true);
      }
      try {
        const r = await cApi('/auth/register', {
          method: 'POST',
          body: { fullName: body.fullName, email, phone, password: body.password },
        });
        localStorage.removeItem(TOKEN_KEY);
        localStorage.setItem(CUSTOMER_TOKEN_KEY, r.token);
        customer = r.user;
        toast('Account created.');
        await startPortal();
      } catch (err) { showErr(err); }
    };
  }
}

// ---------- portal shell ----------
const NAV = [
  ['applications', 'My Applications'],
  ['payments', 'My Payments'],
  ['profile', 'My Profile'],
];

async function loadData() {
  const [a, p] = await Promise.all([
    cApi('/customer/applications'),
    cApi('/customer/payments'),
  ]);
  apps = a;
  payments = p;
}

async function startPortal() {
  await loadData();
  app.innerHTML = `<div class="shell">
    <aside class="side" id="side">
      <a class="logo" href="/">Casa<span>Batangueño</span></a>
      ${NAV.map((n) => `<button data-go="${n[0]}">${n[1]}</button>`).join('')}
      <button data-go="__rentals">Browse rentals</button>
      <button data-go="__site">Public site</button>
    </aside>
    <div class="main">
      <div class="top no-print">
        <button class="btn ghost sm menu-btn" id="menu">☰</button>
        <strong id="title"></strong>
        <div class="who">
          ${avatarHtml(customer)}
          <span class="badge b-info">Customer</span>
          <span id="whoName">${esc(customer.fullName)}</span>
          <button class="btn ghost sm" id="logout">Log out</button>
        </div>
      </div>
      <div id="view"></div>
    </div>
  </div>`;

  $('#side').onclick = (e) => {
    const b = e.target.closest('[data-go]');
    if (!b) return;
    if (b.dataset.go === '__rentals') location.href = '/rentals.html';
    else if (b.dataset.go === '__site') location.href = '/';
    else go(b.dataset.go);
    $('#side').classList.remove('open');
  };
  $('#menu').onclick = () => $('#side').classList.toggle('open');
  $('#logout').onclick = () => {
    localStorage.removeItem(CUSTOMER_TOKEN_KEY);
    customer = null;
    showAuth('login', 'You have been logged out.');
  };
  go(section);
}

function go(name) {
  section = name;
  $$('[data-go]').forEach((b) => b.classList.toggle('on', b.dataset.go === name));
  $('#title').textContent = (NAV.find((n) => n[0] === name) || [])[1] || '';
  const view = $('#view');
  if (name === 'applications') return renderApplications(view);
  if (name === 'payments') return renderPayments(view);
  if (name === 'profile') return renderProfile(view);
}

// ---------- my applications ----------
function renderApplications(view) {
  if (!apps.length) {
    view.innerHTML = `<div class="head"><h2>My Applications</h2><a class="btn sm" href="/rentals.html">Browse rentals</a></div>
      <div class="panel empty-box">
        <p>You have not submitted any rental applications yet.</p>
        <a class="btn" href="/rentals.html">Browse rentals</a>
      </div>`;
    return;
  }

  view.innerHTML = `<div class="head"><h2>My Applications</h2><a class="btn sm" href="/rentals.html">Browse rentals</a></div>
    <div class="panel scroll"><table class="dt">
      <thead><tr><th>Reference</th><th>Property</th><th>Room</th><th>Move-in</th><th>Status</th><th></th></tr></thead>
      <tbody>
        ${apps.map((a) => `<tr>
          <td><b>${esc(a.referenceNumber)}</b></td>
          <td>${esc(a.propertyName || 'Property #' + a.propertyId)}</td>
          <td>${esc(a.roomNumber || '—')}</td>
          <td>${esc(a.expectedMoveInDate)}</td>
          <td>${badge(a.status)}</td>
          <td>
            <button class="btn sm ghost" data-view="${a.id}">View</button>
            ${['Pending', 'Approved'].includes(a.status) ? `<button class="btn sm danger" data-cancel="${a.id}">Cancel</button>` : ''}
          </td>
        </tr>`).join('')}
      </tbody>
    </table></div>`;

  view.onclick = (e) => {
    const vb = e.target.closest('[data-view]');
    if (vb) {
      const a = apps.find((x) => x.id === Number(vb.dataset.view));
      if (a) openAppDetails(a);
      return;
    }
    const cb = e.target.closest('[data-cancel]');
    if (cb) {
      const a = apps.find((x) => x.id === Number(cb.dataset.cancel));
      if (a) confirmCancelApp(a);
    }
  };
}

function openAppDetails(a) {
  openModal(`<div class="modal-head"><h2>${esc(a.referenceNumber)}</h2><button class="x" data-close aria-label="Close">×</button></div>
    <p>${badge(a.status)}</p>
    <div class="detail-grid">
      <div><small>Property</small><strong>${esc(a.propertyName || 'Property #' + a.propertyId)}</strong></div>
      <div><small>Assigned room</small><strong>${esc(a.roomNumber || 'Not assigned yet')}</strong></div>
      <div><small>Preferred room type</small><strong>${esc(a.preferredRoomType)}</strong></div>
      <div><small>Expected move-in</small><strong>${esc(a.expectedMoveInDate)}</strong></div>
      <div><small>Reservation date</small><strong>${esc(a.reservationDate || '—')}</strong></div>
      <div><small>Occupants</small><strong>${esc(a.occupants)}</strong></div>
      <div><small>Applicant name</small><strong>${esc(a.fullName)}</strong></div>
      <div><small>Contact</small><strong>${esc(a.contactNumber)}</strong></div>
    </div>
    <p><small style="color:var(--muted);display:block;font-size:12px;text-transform:uppercase">Message</small>${esc(a.message) || '<span class="muted">No message provided.</span>'}</p>
    <button class="btn ghost" data-close>Close</button>`);
}

function confirmCancelApp(a) {
  const m = openModal(`<div class="modal-head"><h2>Cancel application</h2><button class="x" data-close aria-label="Close">×</button></div>
    <p>Cancel application <strong>${esc(a.referenceNumber)}</strong> for ${esc(a.propertyName || 'this property')}?</p>
    <button class="btn danger" id="confirmCancel">Yes, cancel application</button>
    <button class="btn ghost" data-close>Keep application</button>`, true);
  $('#confirmCancel', m).onclick = async () => {
    try {
      await cApi(`/customer/applications/${a.id}/cancel`, { method: 'PATCH' });
      m.remove();
      toast('Application cancelled.');
      await loadData();
      renderApplications($('#view'));
    } catch (err) { showErr(err); }
  };
}

// ---------- my payments ----------
function renderPayments(view) {
  if (!payments.length) {
    view.innerHTML = `<div class="head"><h2>My Payments</h2></div>
      <div class="panel empty-box"><p>No tenancy linked to your email yet.</p></div>`;
    return;
  }

  view.innerHTML = `<div class="head"><h2>My Payments</h2></div>
    <div class="panel scroll"><table class="dt">
      <thead><tr><th>Month</th><th>Due</th><th>Paid</th><th>Balance</th><th>Status</th><th></th></tr></thead>
      <tbody>
        ${payments.map((p) => `<tr>
          <td><b>${esc(p.billingMonth)}</b></td>
          <td>${money(p.amountDue)}</td>
          <td>${money(p.amountPaid)}</td>
          <td>${money(p.remainingBalance)}</td>
          <td>${badge(p.status)}</td>
          <td><button class="btn sm ghost" data-rcpt="${p.id}">Receipt</button></td>
        </tr>`).join('')}
      </tbody>
    </table></div>`;

  view.onclick = (e) => {
    const b = e.target.closest('[data-rcpt]');
    if (!b) return;
    const p = payments.find((x) => x.id === Number(b.dataset.rcpt));
    if (p) printReceipt(p);
  };
}

function printReceipt(p) {
  const w = window.open('', '_blank', 'width=560,height=720');
  if (!w) return toast('Allow pop-ups to print the receipt.', true);
  w.document.write(`<html><head><title>${esc(p.receiptNumber)}</title><style>body{font-family:Arial,sans-serif;max-width:460px;margin:30px auto;color:#111}
    h2{margin:0}table{width:100%;border-collapse:collapse;margin-top:14px}td{padding:7px 0;border-bottom:1px solid #ddd}td:last-child{text-align:right}.big{font-size:20px;font-weight:700}</style></head>
    <body><h2>CasaBatangueño</h2><p>Official payment receipt (class-project demo)</p><table>
    <tr><td>Receipt no.</td><td>${esc(p.receiptNumber)}</td></tr><tr><td>Reference</td><td>${esc(p.referenceNumber)}</td></tr>
    <tr><td>Tenant</td><td>${esc(p.tenantName || customer.fullName)}</td></tr><tr><td>Property / Room</td><td>${esc(p.propertyName || '—')} / ${esc(p.roomNumber || '—')}</td></tr>
    <tr><td>Billing month</td><td>${esc(p.billingMonth)}</td></tr><tr><td>Payment date</td><td>${esc(p.paymentDate || '—')}</td></tr><tr><td>Method</td><td>${esc(p.paymentMethod)}</td></tr>
    <tr><td>Amount due</td><td>${money(p.amountDue)}</td></tr><tr><td class="big">Amount paid</td><td class="big">${money(p.amountPaid)}</td></tr>
    <tr><td>Remaining balance</td><td>${money(p.remainingBalance)}</td></tr><tr><td>Status</td><td>${esc(p.status)}</td></tr></table>
    <script>window.onload=()=>window.print()<\/script></body></html>`);
  w.document.close();
}

// ---------- my profile ----------
function renderProfile(view) {
  view.innerHTML = `<div class="head"><h2>My Profile</h2></div>
    <div class="profile-grid">
      <div class="panel">
        <div class="nav-drop-head-row" style="margin-bottom:14px">
          ${avatarHtml(customer, 'lg')}
          <div class="nav-drop-head-info">
            <h3 style="margin:0">Profile details</h3>
            <small class="muted">${esc(customer.email)}</small>
          </div>
        </div>
        <form id="profileForm">
          <div class="field"><label>Full name *</label><input name="fullName" value="${esc(customer.fullName)}" required></div>
          <div class="field"><label>Email</label><input value="${esc(customer.email)}" disabled></div>
          <div class="field"><label>Phone</label><input name="phone" value="${esc(customer.phone || '')}"></div>
          <button class="btn">Save profile</button>
        </form>
      </div>
      <div class="panel">
        <h3>${customer.hasPassword ? 'Change password' : 'Set a password (optional)'}</h3>
        <form id="passwordForm">
          ${customer.hasPassword ? '<div class="field"><label>Current password *</label><input name="currentPassword" type="password" required autocomplete="current-password"></div>' : ''}
          <div class="field"><label>New password (8+ chars) *</label><input name="newPassword" type="password" minlength="8" required autocomplete="new-password"></div>
          <div class="field"><label>Confirm new password *</label><input name="confirmPassword" type="password" minlength="8" required autocomplete="new-password"></div>
          <button class="btn">${customer.hasPassword ? 'Update password' : 'Save password'}</button>
        </form>
      </div>
    </div>`;

  $('#profileForm').onsubmit = async (e) => {
    e.preventDefault();
    try {
      const updated = await cApi('/customer/profile', {
        method: 'PUT',
        body: Object.fromEntries(new FormData(e.target)),
      });
      customer = updated;
      if ($('#whoName')) $('#whoName').textContent = updated.fullName;
      toast('Profile updated.');
    } catch (err) { showErr(err); }
  };

  $('#passwordForm').onsubmit = async (e) => {
    e.preventDefault();
    const body = Object.fromEntries(new FormData(e.target));
    if (body.newPassword !== body.confirmPassword) {
      return toast('New passwords do not match.', true);
    }
    try {
      await cApi('/customer/password', {
        method: 'PUT',
        body: { currentPassword: body.currentPassword || '', newPassword: body.newPassword },
      });
      customer.hasPassword = true;
      toast('Password updated.');
      renderProfile(view);
    } catch (err) { showErr(err); }
  };
}

// ---------- boot ----------
(async function boot() {
  if (!localStorage.getItem(CUSTOMER_TOKEN_KEY)) return showAuth('login');
  try {
    const me = await cApi('/auth/me');
    if (me.role !== 'customer') {
      localStorage.removeItem(CUSTOMER_TOKEN_KEY);
      return showAuth('login', 'Please use a customer account.');
    }
    customer = me;
    await startPortal();
  } catch {
    localStorage.removeItem(CUSTOMER_TOKEN_KEY);
    showAuth('login');
  }
})();
