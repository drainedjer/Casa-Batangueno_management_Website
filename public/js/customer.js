/* customer.js - customer applications, payments/receipts, and profile portal */
const app = $('#app');
let customer = null;
let apps = [];
let payments = [];
const _initSec = new URLSearchParams(location.search).get('section');
const _savedSec = readStore(CUSTOMER_SECTION_KEY, 'applications');
let section = ['applications', 'payments', 'profile'].includes(_initSec)
  ? _initSec
  : (['applications', 'payments', 'profile'].includes(_savedSec) ? _savedSec : 'applications');

const cApi = (path, opts = {}) => api(path, { ...opts, tokenKey: CUSTOMER_TOKEN_KEY });
const showErr = (err) => { if (!err?.handled) toast(err.message, true); };

function redirectToSite() {
  location.replace('/');
}

function onSessionExpired() {
  localStorage.removeItem(CUSTOMER_TOKEN_KEY);
  customer = null;
  redirectToSite();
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
    else go(b.dataset.go);
    $('#side').classList.remove('open');
  };
  $('#menu').onclick = () => $('#side').classList.toggle('open');
  $('#logout').onclick = async () => {
    localStorage.removeItem(CUSTOMER_TOKEN_KEY);
    writeStore(CUSTOMER_SECTION_KEY, null);
    writeStore(CUSTOMER_PROFILE_DRAFT_KEY, null);
    if (typeof firebaseSignOut === 'function') await firebaseSignOut();
    customer = null;
    redirectToSite();
  };
  go(section);
}

function go(name) {
  section = name;
  writeStore(CUSTOMER_SECTION_KEY, name);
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
  const profileDraft = readStore(CUSTOMER_PROFILE_DRAFT_KEY, null);
  const draftName = profileDraft && profileDraft.fullName !== undefined ? profileDraft.fullName : customer.fullName;
  const draftPhone = profileDraft && profileDraft.phone !== undefined ? profileDraft.phone : (customer.phone || '');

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
          <div class="field"><label>Full name *</label><input name="fullName" value="${esc(draftName)}" required></div>
          <div class="field"><label>Email</label><input value="${esc(customer.email)}" disabled></div>
          <div class="field"><label>Phone</label><input name="phone" value="${esc(draftPhone)}"></div>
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

  const pForm = $('#profileForm');
  if (pForm) {
    pForm.addEventListener('input', () => {
      writeStore(CUSTOMER_PROFILE_DRAFT_KEY, {
        fullName: pForm.elements.fullName?.value ?? '',
        phone: pForm.elements.phone?.value ?? '',
      });
    });
  }

  $('#profileForm').onsubmit = async (e) => {
    e.preventDefault();
    try {
      const updated = await cApi('/customer/profile', {
        method: 'PUT',
        body: Object.fromEntries(new FormData(e.target)),
      });
      writeStore(CUSTOMER_PROFILE_DRAFT_KEY, null);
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
let lastCustomerSync = 0;
async function syncCustomerOnFocus() {
  if (!customer || document.visibilityState === 'hidden') return;
  if (Date.now() - lastCustomerSync < 4000) return;
  if (document.querySelector('.modal-back')) return;
  lastCustomerSync = Date.now();
  try {
    await loadData();
    if (section === 'applications') renderApplications($('#view'));
    else if (section === 'payments') renderPayments($('#view'));
  } catch {}
}

(async function boot() {
  if (!localStorage.getItem(CUSTOMER_TOKEN_KEY)) return redirectToSite();
  try {
    const me = await cApi('/auth/me');
    if (me.role !== 'customer') {
      localStorage.removeItem(CUSTOMER_TOKEN_KEY);
      return redirectToSite();
    }
    customer = me;
    lastCustomerSync = Date.now();
    await startPortal();
    document.addEventListener('visibilitychange', syncCustomerOnFocus);
    window.addEventListener('focus', syncCustomerOnFocus);
  } catch {
    localStorage.removeItem(CUSTOMER_TOKEN_KEY);
    redirectToSite();
  }
})();
