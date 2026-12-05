/* layout.js - shared 74px navbar, login overlay modal, mobile drawer, and footer for all public pages */
(function initLayout() {
  const NAV_ITEMS = [
    { href: '/rentals.html', label: 'Find a Rental', match: ['/rentals.html'] },
    { href: '/how-it-works.html', label: 'How it Works', match: ['/how-it-works.html'] },
    { href: '/about.html', label: 'About / FAQ', match: ['/about.html'] },
  ];

  const path = location.pathname || '/';
  const isActive = (item) => item.match.includes(path);

  const AUTH_MODAL_SESSION_KEY = 'CasaBatangueño_auth_modal_' + path;

  function saveAuthDraft(patch) {
    const prev = readStore(AUTH_DRAFT_KEY, {});
    writeStore(AUTH_DRAFT_KEY, { ...prev, ...patch });
  }

  function routeByRole(token, user) {
    writeSession(AUTH_MODAL_SESSION_KEY, null);
    saveAuthDraft({ mode: 'login', loginEmail: user?.email || '', fullName: '', registerEmail: '', phone: '' });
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
    const clearModalSession = () => writeSession(AUTH_MODAL_SESSION_KEY, null);
    m.addEventListener('mousedown', (e) => { if (e.target === m) clearModalSession(); });
    m.addEventListener('click', (e) => { if (e.target.closest('[data-close]')) clearModalSession(); });

    const render = (msg = '') => {
      writeSession(AUTH_MODAL_SESSION_KEY, mode);
      saveAuthDraft({ mode });
      const draft = readStore(AUTH_DRAFT_KEY, {});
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
          <div class="field"><label>Full name</label><input name="fullName" value="${esc(draft.fullName || '')}" placeholder="Juan A. Decastro" required autocomplete="name"></div>
          <div class="field"><label>Email address</label><input name="email" type="email" value="${esc(draft.registerEmail || '')}" placeholder="example@gmail.com" pattern=".+@gmail\\.com$" title="Please use a @gmail.com email address" required autocomplete="email"></div>
          <div class="field"><label>Phone (optional)</label><div class="phone-wrap"><span class="phone-prefix">+63</span><input name="phone" type="tel" inputmode="numeric" maxlength="12" value="${esc(draft.phone || '')}" placeholder="9** *** ****" autocomplete="tel-national"></div></div>
          <div class="field"><label>Password</label><input name="password" type="password" minlength="8" required autocomplete="new-password"></div>
          <div class="field"><label>Confirm password</label><input name="confirmPassword" type="password" minlength="8" required autocomplete="new-password"></div>
          <button class="btn" style="width:100%;justify-content:center">Create account</button>
        </form>` : `
        <form id="loginForm">
          <div class="field"><label>Email</label><input name="email" type="email" value="${esc(draft.loginEmail || '')}" required autocomplete="username"></div>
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
        const loginEmailInput = $('#loginForm [name=email]', m);
        if (loginEmailInput) {
          loginEmailInput.addEventListener('input', () => {
            saveAuthDraft({ loginEmail: loginEmailInput.value });
          });
        }
        $('#loginForm', m).onsubmit = async (e) => {
          e.preventDefault();
          try {
            const body = Object.fromEntries(new FormData(e.target));
            saveAuthDraft({ loginEmail: String(body.email || '').trim() });
            const r = await api('/auth/login', {
              method: 'POST',
              body,
              tokenKey: null,
            });
            m.remove();
            routeByRole(r.token, r.user);
          } catch (err) {
            if (!err?.handled) toast(err.message, true);
          }
        };
      } else {
        const regForm = $('#registerForm', m);
        const phoneInput = $('#registerForm [name=phone]', m);
        const persistReg = () => {
          if (!regForm) return;
          saveAuthDraft({
            fullName: regForm.elements.fullName?.value || '',
            registerEmail: regForm.elements.email?.value || '',
            phone: regForm.elements.phone?.value || '',
          });
        };
        if (phoneInput) {
          phoneInput.addEventListener('input', () => {
            let d = phoneInput.value.replace(/\D/g, '');
            if (d.startsWith('63') && d.length > 10) d = d.slice(2);
            if (d.startsWith('0')) d = d.slice(1);
            d = d.slice(0, 10);
            const parts = [d.slice(0, 3), d.slice(3, 6), d.slice(6, 10)].filter(Boolean);
            phoneInput.value = parts.join(' ');
            persistReg();
          });
        }
        if (regForm) regForm.addEventListener('input', persistReg);
        regForm.onsubmit = async (e) => {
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
        clearModalSession();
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
    const linksHtml = NAV_ITEMS.map((item) => {
      const cls = ['cb-nav-link', isActive(item) ? 'active' : ''].filter(Boolean).join(' ');
      const aria = isActive(item) ? ' aria-current="page"' : '';
      return `<a class="${cls}" href="${item.href}"${aria}>${esc(item.label)}</a>`;
    }).join('');

    const hasToken = !!(localStorage.getItem(CUSTOMER_TOKEN_KEY) || localStorage.getItem(TOKEN_KEY));
    const startSolid = document.body.dataset.navSolid === 'true';

    navHost.innerHTML = `<header class="nav${startSolid ? ' is-solid' : ''}" id="mainHeader">
      <div class="cb-nav-inner">
        <div class="cb-nav-left">
          <a class="cb-logo" id="brandHomeLink" href="/">Casa<span>Batangueño</span></a>
          <span class="cb-nav-divider" aria-hidden="true"></span>
          <a class="cb-nav-loc" href="/rentals.html" title="Alangilan, Batangas City">
            <span>Alangilan</span>
            <svg width="10" height="10" viewBox="0 0 12 12" fill="none" aria-hidden="true">
              <path d="M2.5 4.5L6 8L9.5 4.5" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/>
            </svg>
          </a>
        </div>

        <nav class="cb-nav-center" aria-label="Main navigation">
          ${linksHtml}
        </nav>

        <div class="cb-nav-right">
          <button type="button" class="cb-mobile-menu-btn" id="mobileMenuBtn" aria-label="Open navigation menu" aria-expanded="false" aria-controls="mobileDrawer">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true">
              <path d="M4 7h16M4 12h16M4 17h16"/>
            </svg>
            <span>Menu</span>
          </button>
          <div class="nav-auth-slot" id="navAuthSlot">${hasToken ? '' : ''}</div>
        </div>
      </div>
    </header>
    <div class="cb-mobile-drawer" id="mobileDrawer" aria-label="Mobile navigation">
      ${NAV_ITEMS.map((item) => `<a${isActive(item) ? ' class="active" aria-current="page"' : ''} href="${item.href}">${esc(item.label)}</a>`).join('')}
      <button type="button" class="cb-drawer-btn" id="drawerAuthBtn">Log in / Sign up</button>
    </div>`;

    const headerEl = document.getElementById('mainHeader');
    const authSlot = document.getElementById('navAuthSlot');
    const drawer = document.getElementById('mobileDrawer');
    const mobileMenuBtn = document.getElementById('mobileMenuBtn');
    const drawerAuthBtn = document.getElementById('drawerAuthBtn');
    const brandHomeLink = document.getElementById('brandHomeLink');

    const updateNavSolid = () => {
      if (!headerEl) return;
      const detailOpen = typeof window.isDetailOpen === 'function' && window.isDetailOpen();
      const scrolled = window.scrollY > window.innerHeight * 0.3;
      headerEl.classList.toggle('is-solid', startSolid || detailOpen || scrolled);
    };

    window.updateNavSolid = updateNavSolid;
    window.addEventListener('scroll', updateNavSolid, { passive: true });
    window.addEventListener('resize', updateNavSolid, { passive: true });
    updateNavSolid();

    if (brandHomeLink) {
      brandHomeLink.addEventListener('click', (e) => {
        if (typeof window.isDetailOpen === 'function' && window.isDetailOpen() && typeof window.closeDetailView === 'function') {
          e.preventDefault();
          window.closeDetailView();
        }
      });
    }

    const closeDrawer = () => {
      if (drawer) drawer.classList.remove('open');
      if (mobileMenuBtn) mobileMenuBtn.setAttribute('aria-expanded', 'false');
    };

    if (mobileMenuBtn && drawer) {
      mobileMenuBtn.onclick = (e) => {
        e.stopPropagation();
        const isOpen = drawer.classList.toggle('open');
        mobileMenuBtn.setAttribute('aria-expanded', String(isOpen));
      };
      drawer.addEventListener('click', (e) => {
        if (e.target.closest('a')) closeDrawer();
      });
    }

    document.addEventListener('click', (e) => {
      if (drawer && drawer.classList.contains('open') && !drawer.contains(e.target) && !e.target.closest('#mobileMenuBtn')) {
        closeDrawer();
      }
    });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') closeDrawer();
    });
    window.addEventListener('resize', () => {
      if (window.innerWidth > 1000) closeDrawer();
    }, { passive: true });

    if (drawerAuthBtn) {
      drawerAuthBtn.onclick = () => {
        closeDrawer();
        openAuthModal('login');
      };
    }

    const renderNavAuth = (user) => {
      if (!authSlot) return;
      if (!user) {
        authSlot.innerHTML = `<button type="button" id="navLoginBtn" class="cb-nav-pill" aria-label="Log in or sign up">
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true">
            <path d="M4 7h16M4 12h16M4 17h16"/>
          </svg>
          <span class="cb-nav-user-circle" aria-hidden="true">
            <svg width="13" height="13" viewBox="0 0 24 24" fill="currentColor">
              <path d="M12 12a4.5 4.5 0 1 0 0-9 4.5 4.5 0 0 0 0 9zm0 2c-4.4 0-8 2.4-8 5.3V21h16v-1.7c0-2.9-3.6-5.3-8-5.3z"/>
            </svg>
          </span>
        </button>`;
        const loginBtn = document.getElementById('navLoginBtn');
        if (loginBtn) {
          loginBtn.onclick = (e) => {
            e.preventDefault();
            closeDrawer();
            openAuthModal('login');
          };
        }
        if (drawerAuthBtn) drawerAuthBtn.style.display = 'block';
        return;
      }

      if (drawerAuthBtn) drawerAuthBtn.style.display = 'none';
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
        if (drawer && !drawer.contains(e.target) && !e.target.closest('#navLoginBtn')) closeDrawer();
      });
      document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') {
          if (drop && drop.isConnected) setOpen(false);
          closeDrawer();
        }
      });

      if (logoutBtn) {
        logoutBtn.onclick = async () => {
          localStorage.removeItem(CUSTOMER_TOKEN_KEY);
          localStorage.removeItem(TOKEN_KEY);
          if (typeof firebaseSignOut === 'function') await firebaseSignOut();
          closeDrawer();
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
      const savedModalMode = readSession(AUTH_MODAL_SESSION_KEY, null);
      if (savedModalMode === 'login' || savedModalMode === 'register') {
        openAuthModal(savedModalMode);
      }
    } else {
      resolveCurrentUser().then((u) => {
        renderNavAuth(u);
        if (!u) {
          const savedModalMode = readSession(AUTH_MODAL_SESSION_KEY, null);
          if (savedModalMode === 'login' || savedModalMode === 'register') {
            openAuthModal(savedModalMode);
          }
        } else {
          writeSession(AUTH_MODAL_SESSION_KEY, null);
        }
      });
    }
  }

  const footerHost = document.getElementById('site-footer');
  if (footerHost) {
    const year = new Date().getFullYear();
    footerHost.innerHTML = `<footer id="contact">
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
    </footer>`;
  }

})();

