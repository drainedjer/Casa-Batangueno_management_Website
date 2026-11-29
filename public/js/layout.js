/* layout.js - shared navbar, login overlay modal, and footer for all public pages */
(function initLayout() {
  const NAV_ITEMS = [
    { href: '/', label: 'Home', match: ['/', '/index.html'] },
    { href: '/rentals.html', label: 'Find a Rental', match: ['/rentals.html'] },
    { href: '/how-it-works.html', label: 'How it Works', match: ['/how-it-works.html'] },
    { href: '/about.html', label: 'About / FAQ', match: ['/about.html'] },
    { href: '/login.html', label: 'Login', match: ['/login.html', '/owner.html', '/customer.html'], isBtn: true },
  ];

  const path = location.pathname || '/';
  const isActive = (item) => item.match.includes(path);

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

  function openAuthModal(initialMode = 'login') {
    const m = openModal('', true);
    let mode = initialMode;

    const render = (msg = '') => {
      const isReg = mode === 'register';
      $('.modal', m).innerHTML = `
        <div class="modal-head">
          <a class="logo" href="/">Casa<span>Batangueño</span></a>
          <button class="x" data-close aria-label="Close">×</button>
        </div>
        <h2 style="margin-bottom:4px">${isReg ? 'Create Customer Account' : 'Sign in to CasaBatangueño'}</h2>
        <p class="muted" style="margin-top:0">${esc(msg) || (isReg ? 'Register with your @gmail.com email to track rental applications and payments.' : 'One login for customers, staff, owners, and administrators.')}</p>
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
        </form>`}`;

      $$('[data-tab]', m).forEach((b) => (b.onclick = () => {
        mode = b.dataset.tab;
        render();
      }));

      bindGoogleLogin(m, (r) => {
        m.remove();
        routeByRole(r.token, r.user);
      });

      if (!isReg) {
        $('#loginForm', m).onsubmit = async (e) => {
          e.preventDefault();
          try {
            const r = await api('/auth/login', {
              method: 'POST',
              body: Object.fromEntries(new FormData(e.target)),
              tokenKey: null,
            });
            m.remove();
            routeByRole(r.token, r.user);
          } catch (err) {
            if (!err?.handled) toast(err.message, true);
          }
        };
      } else {
        const phoneInput = $('#registerForm [name=phone]', m);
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
        $('#registerForm', m).onsubmit = async (e) => {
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
            m.remove();
            toast('Account created.');
            routeByRole(r.token, r.user);
          } catch (err) {
            if (!err?.handled) toast(err.message, true);
          }
        };
      }
    };

    const onKey = (e) => {
      if (e.key === 'Escape') {
        m.remove();
        document.removeEventListener('keydown', onKey);
      }
    };
    document.addEventListener('keydown', onKey);
    render();
  }

  window.openAuthModal = openAuthModal;

  const navHost = document.getElementById('site-nav');
  if (navHost) {
    const publicLinks = NAV_ITEMS.filter((item) => !item.isBtn);
    const linksHtml = publicLinks.map((item) => {
      const classes = isActive(item) ? 'active' : '';
      const aria = isActive(item) ? ' aria-current="page"' : '';
      return `<a${classes ? ` class="${classes}"` : ''} href="${item.href}"${aria}>${esc(item.label)}</a>`;
    }).join('');

    const hasToken = !!(localStorage.getItem(CUSTOMER_TOKEN_KEY) || localStorage.getItem(TOKEN_KEY));
    navHost.innerHTML = `<header class="nav"><div class="container">
      <a class="logo" href="/">Casa<span>Batangueño</span></a>
      <button class="burger btn ghost sm" id="burger" aria-label="Toggle navigation menu" aria-expanded="false">☰</button>
      <nav class="nav-links" id="navLinks" aria-label="Main navigation">
        ${linksHtml}
        <div class="nav-auth-slot" id="navAuthSlot">${hasToken ? '' : '<a id="navLoginBtn" class="btn sm" href="/login.html">Login</a>'}</div>
      </nav>
    </div></header>`;

    const burger = document.getElementById('burger');
    const navLinks = document.getElementById('navLinks');
    const authSlot = document.getElementById('navAuthSlot');

    const closeMobileMenu = () => {
      if (navLinks) navLinks.classList.remove('open');
      if (burger) burger.setAttribute('aria-expanded', 'false');
    };

    const renderNavAuth = (user) => {
      if (!authSlot) return;
      if (!user) {
        authSlot.innerHTML = '<a id="navLoginBtn" class="btn sm" href="/login.html">Login</a>';
        const loginBtn = document.getElementById('navLoginBtn');
        if (loginBtn) {
          loginBtn.onclick = (e) => {
            e.preventDefault();
            closeMobileMenu();
            openAuthModal('login');
          };
        }
        return;
      }

      const menuLinks = user.role === 'customer'
        ? `<a href="/customer.html?section=profile" role="menuitem">My Profile</a>
           <a href="/customer.html?section=applications" role="menuitem">My Applications</a>
           <a href="/customer.html?section=payments" role="menuitem">My Payments</a>`
        : `<a href="/owner.html" role="menuitem">Management Portal</a>`;

      authSlot.innerHTML = `<div class="nav-dropdown" id="navProfileDrop">
        <button type="button" class="nav-profile-btn" id="navProfileBtn" aria-expanded="false" aria-haspopup="menu">
          ${avatarHtml(user)}
          <span class="nav-profile-name">${esc(user.fullName)}</span>
          <span class="nav-caret" aria-hidden="true">▾</span>
        </button>
        <div class="nav-drop-menu" role="menu">
          <div class="nav-drop-head">
            <div class="nav-drop-head-row">
              ${avatarHtml(user, 'lg')}
              <div class="nav-drop-head-info">
                <strong>${esc(user.fullName)}</strong>
                <small>${esc(user.email)}</small>
                <span class="nav-drop-role">${esc(user.role)}</span>
              </div>
            </div>
          </div>
          ${menuLinks}
          <button type="button" class="nav-drop-logout" id="navLogoutBtn" role="menuitem">Log out</button>
        </div>
      </div>`;

      const drop = document.getElementById('navProfileDrop');
      const btn = document.getElementById('navProfileBtn');
      const logoutBtn = document.getElementById('navLogoutBtn');

      const setOpen = (open) => {
        if (!drop || !btn) return;
        drop.classList.toggle('open', open);
        btn.setAttribute('aria-expanded', String(open));
      };

      if (btn) {
        btn.onclick = (e) => {
          e.stopPropagation();
          setOpen(!drop.classList.contains('open'));
        };
      }

      document.addEventListener('click', (e) => {
        if (drop && drop.isConnected && !drop.contains(e.target)) setOpen(false);
      });
      document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape' && drop && drop.isConnected) setOpen(false);
      });

      if (logoutBtn) {
        logoutBtn.onclick = async () => {
          localStorage.removeItem(CUSTOMER_TOKEN_KEY);
          localStorage.removeItem(TOKEN_KEY);
          if (typeof firebaseSignOut === 'function') await firebaseSignOut();
          closeMobileMenu();
          renderNavAuth(null);
          toast('You have been logged out.');
        };
      }
    };

    const resolveCurrentUser = async () => {
      for (const key of [CUSTOMER_TOKEN_KEY, TOKEN_KEY]) {
        const token = localStorage.getItem(key);
        if (!token) continue;
        try {
          const res = await fetch('/api/auth/me', { headers: { Authorization: 'Bearer ' + token } });
          if (res.ok) return await res.json();
          localStorage.removeItem(key);
        } catch {
          return null;
        }
      }
      return null;
    };

    if (!hasToken) {
      renderNavAuth(null);
    } else {
      resolveCurrentUser().then((u) => renderNavAuth(u));
    }

    if (burger && navLinks) {
      burger.onclick = () => {
        const open = navLinks.classList.toggle('open');
        burger.setAttribute('aria-expanded', String(open));
      };
      navLinks.onclick = (e) => {
        if (e.target.closest('a')) closeMobileMenu();
      };
    }
  }

  const footerHost = document.getElementById('site-footer');
  if (footerHost) {
    const year = new Date().getFullYear();
    footerHost.innerHTML = `<footer id="contact"><div class="container">
      <div class="footer-grid">
        <div>
          <a class="logo" href="/">Casa<span>Batangueño</span></a>
          <p class="footer-desc">Verified apartments, dormitories, studio units, and boarding houses around Alangilan, Batangas City.</p>
        </div>
        <div class="footer-contact">
          <strong>Contact</strong>
          <p>Alangilan, Batangas City · <a href="mailto:owner@casa-bat.com">owner@casa-bat.com</a> · <a href="tel:+639175550101">+63 917 555 0101</a></p>
        </div>
      </div>
      <p class="footer-copy">&copy; ${year} CasaBatangueño. All rights reserved.</p>
    </div></footer>`;
  }
})();
