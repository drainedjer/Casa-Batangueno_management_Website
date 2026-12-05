/* login.js - unified login for Customer, Staff, Owner, and Admin + Gmail customer registration */
const app = $('#app');
let authMode = new URLSearchParams(location.search).get('tab') === 'register' ? 'register' : 'login';

function routeByRole(token, user) {
  if (user.role === 'customer') {
    localStorage.removeItem(TOKEN_KEY);
    localStorage.setItem(CUSTOMER_TOKEN_KEY, token);
    location.href = '/customer.html';
  } else {
    localStorage.removeItem(CUSTOMER_TOKEN_KEY);
    localStorage.setItem(TOKEN_KEY, token);
    location.href = '/owner.html';
  }
}

function renderAuth(mode = authMode, msg = '') {
  authMode = mode;
  const isReg = authMode === 'register';
  app.innerHTML = `<div class="login-wrap"><div class="login">
    <a class="logo" href="/" style="display:block;margin-bottom:6px">Casa<span>Batangueño</span></a>
    <h2>${isReg ? 'Create Customer Account' : 'Sign in to CasaBatangueño'}</h2>
    <p class="muted">${esc(msg) || (isReg ? 'Register with your @gmail.com email to track rental applications and payments.' : 'One login for customers, staff, owners, and administrators.')}</p>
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
      <div class="role-summary">
        <h3>Role access</h3>
        <table class="role-table">
          <thead><tr><th>Permission</th><th>Staff</th><th>Owner</th><th>Admin</th><th>Cust.</th></tr></thead>
          <tbody>
            <tr><td>Browse rentals &amp; apply</td><td>—</td><td>—</td><td>—</td><td>✓</td></tr>
            <tr><td>View/cancel own applications</td><td>—</td><td>—</td><td>—</td><td>✓</td></tr>
            <tr><td>View own payments &amp; receipts</td><td>—</td><td>—</td><td>—</td><td>✓</td></tr>
            <tr><td>View dashboard, reports &amp; data</td><td>✓</td><td>✓</td><td>✓</td><td>✗</td></tr>
            <tr><td>Add/edit rooms, tenants, billing, apps</td><td>✓</td><td>✓</td><td>✓</td><td>✗</td></tr>
            <tr><td>Manage properties &amp; buildings</td><td>✗</td><td>✓</td><td>✓</td><td>✗</td></tr>
            <tr><td>Delete rooms, tenants, expenses</td><td>✗</td><td>✓</td><td>✓</td><td>✗</td></tr>
            <tr><td>Reset demo data</td><td>✗</td><td>✓</td><td>✓</td><td>✗</td></tr>
            <tr><td>Manage system users</td><td>✗</td><td>✗</td><td>✓</td><td>✗</td></tr>
          </tbody>
        </table>
      </div>
    </form>`}
    <div class="auth-links">
      <a href="/">← Back to public site</a>
    </div>
  </div></div>`;

  $$('[data-tab]').forEach((b) => (b.onclick = () => renderAuth(b.dataset.tab)));
  bindGoogleLogin(app, (r) => routeByRole(r.token, r.user));

  if (!isReg) {
    $$('[data-fill]').forEach((b) => (b.onclick = () => {
      const [e, p] = b.dataset.fill.split('|');
      $('[name=email]').value = e;
      $('[name=password]').value = p;
    }));
    $('#loginForm').onsubmit = async (e) => {
      e.preventDefault();
      try {
        const r = await api('/auth/login', {
          method: 'POST',
          body: Object.fromEntries(new FormData(e.target)),
          tokenKey: null,
        });
        routeByRole(r.token, r.user);
      } catch (err) {
        if (!err?.handled) toast(err.message, true);
      }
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
        const r = await api('/auth/register', {
          method: 'POST',
          body: { fullName: body.fullName, email, phone, password: body.password },
          tokenKey: null,
        });
        toast('Account created.');
        routeByRole(r.token, r.user);
      } catch (err) {
        if (!err?.handled) toast(err.message, true);
      }
    };
  }
}

renderAuth(authMode);
