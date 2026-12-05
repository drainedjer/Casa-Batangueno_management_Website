/**
  app.js - Express application: REST API + static frontend.
  Sections: helpers, authorization, public API, dashboard, CRUD modules, reports.
 */
require('dotenv').config();
const fs = require('fs');
const https = require('https');
const crypto = require('crypto');
const express = require('express');
const path = require('path');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const db = require('./db');

let mailer = null;
try {
  mailer = require('./mailer');
} catch (err) {
  console.error('Mailer init warning:', err.message);
}

const app = express();
app.set('trust proxy', 1);
app.use(express.json({ limit: '2mb' }));
if (!process.env.VERCEL) {
  app.use(express.static(path.join(__dirname, '..', 'public')));
}

let firebaseWebConfig = null;
let firebaseAdminAuth = null;
let cachedGoogleCerts = { certs: null, expiresAt: 0 };

function fetchGoogleSecureTokenCerts() {
  if (cachedGoogleCerts.certs && Date.now() < cachedGoogleCerts.expiresAt) {
    return Promise.resolve(cachedGoogleCerts.certs);
  }
  return new Promise((resolve, reject) => {
    https.get('https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com', (resp) => {
      if (resp.statusCode !== 200) {
        resp.resume();
        return reject(new Error(`Cert fetch failed (${resp.statusCode})`));
      }
      let body = '';
      resp.on('data', (chunk) => { body += chunk; });
      resp.on('end', () => {
        try {
          const certs = JSON.parse(body);
          const cc = String(resp.headers['cache-control'] || '');
          const m = cc.match(/max-age=(\d+)/i);
          const ttlMs = m ? Number(m[1]) * 1000 : 300000;
          cachedGoogleCerts = { certs, expiresAt: Date.now() + ttlMs };
          resolve(certs);
        } catch (e) {
          reject(e);
        }
      });
    }).on('error', reject);
  });
}

async function verifyFirebaseIdToken(idToken) {
  if (firebaseAdminAuth) {
    return firebaseAdminAuth.verifyIdToken(idToken);
  }
  if (!firebaseWebConfig || !firebaseWebConfig.projectId) {
    throw new Error('Firebase is not configured.');
  }
  const decodedHeader = jwt.decode(idToken, { complete: true });
  const kid = decodedHeader && decodedHeader.header && decodedHeader.header.kid;
  if (!kid || decodedHeader.header.alg !== 'RS256') {
    throw new Error('Invalid token header.');
  }
  const certs = await fetchGoogleSecureTokenCerts();
  const cert = certs[kid];
  if (!cert) throw new Error('Unknown signing key.');
  const projectId = firebaseWebConfig.projectId;
  const payload = jwt.verify(idToken, cert, {
    algorithms: ['RS256'],
    audience: projectId,
    issuer: `https://securetoken.google.com/${projectId}`,
  });
  if (!payload || typeof payload.sub !== 'string' || !payload.sub) {
    throw new Error('Invalid subject.');
  }
  return payload;
}

try {
  const cfgPath = path.join(__dirname, '..', 'firebase-applet-config.json');
  const raw = fs.existsSync(cfgPath)
    ? JSON.parse(fs.readFileSync(cfgPath, 'utf8'))
    : require('../firebase-applet-config.json');
  if (raw && raw.projectId && raw.projectId !== 'remixed-project-id' && raw.apiKey) {
    firebaseWebConfig = {
      apiKey: raw.apiKey,
      authDomain: raw.authDomain,
      projectId: raw.projectId,
      appId: raw.appId,
      messagingSenderId: raw.messagingSenderId,
      storageBucket: raw.storageBucket,
    };
    try {
      const { initializeApp: initAdminApp, getApps: getAdminApps, getApp: getAdminApp } = require('firebase-admin/app');
      const { getAuth: getAdminAuth } = require('firebase-admin/auth');
      const fbApp = getAdminApps().length ? getAdminApp() : initAdminApp({ projectId: raw.projectId });
      firebaseAdminAuth = getAdminAuth(fbApp);
    } catch (adminErr) {
      console.warn('firebase-admin init fallback active:', adminErr.message);
    }
  }
} catch (err) {
  console.error('Firebase config init warning:', err.message);
}

// ============================== helpers ==============================
const today = () => new Date().toISOString().slice(0, 10);
const num = (v) => (Number.isFinite(Number(v)) ? Number(v) : 0);
const str = (v) => (typeof v === 'string' ? v.trim() : '');
const sum = (arr, fn) => arr.reduce((t, x) => t + fn(x), 0);
const fail = (res, code, msg) => res.status(code).json({ error: msg });
const asyncSafe = (fn) => async (req, res) => {
  try { await fn(req, res); } catch (e) { console.error(e); fail(res, 500, 'Server error.'); }
};

function getRange(q) {
  const now = new Date();
  const iso = (d) => d.toISOString().slice(0, 10);
  if (q.range === 'custom' && q.start && q.end) return { start: q.start, end: q.end };
  if (q.range === 'today') return { start: today(), end: today() };
  if (q.range === 'week') {
    const s = new Date(now); s.setDate(s.getDate() - 6);
    return { start: iso(s), end: today() };
  }
  if (q.range === 'month') {
    const ym = today().slice(0, 7);
    return { start: `${ym}-01`, end: `${ym}-31` };
  }
  if (q.range === 'year') return { start: `${now.getFullYear()}-01-01`, end: `${now.getFullYear()}-12-31` };
  return { start: '2000-01-01', end: '2099-12-31' };
}
const inRange = (d, r) => !!d && d >= r.start && d <= r.end;

/** Work out payment status/balance from the amounts and due date. */
function finishPayment(p) {
  p.amountDue = num(p.amountDue);
  p.amountPaid = num(p.amountPaid);
  p.remainingBalance = Math.max(0, p.amountDue - p.amountPaid);
  if (p.remainingBalance === 0) p.status = 'Paid';
  else if (p.amountPaid > 0) p.status = 'Partial';
  else p.status = p.dueDate < today() ? 'Overdue' : 'Pending';
  return p;
}

function enrichProperty(p, allRooms) {
  const rooms = allRooms.filter((r) => r.propertyId === p.id);
  const open = rooms.filter((r) => r.status === 'Available' && r.availableBeds > 0);
  return {
    ...p,
    totalRoomsCount: rooms.length,
    availableRoomsCount: open.length,
    availableBedsCount: sum(open, (r) => r.availableBeds),
  };
}

// ============================== authorization ==============================
async function signAuthToken(user) {
  const secret = await db.getJwtSecret();
  return jwt.sign({ id: user.id, role: user.role, name: user.fullName }, secret, { expiresIn: '12h' });
}

async function auth(req, res, next) {
  const h = req.headers.authorization || '';
  const token = h.startsWith('Bearer ') ? h.slice(7) : '';
  if (!token) return fail(res, 401, 'Please log in again.');
  let secret;
  try {
    secret = await db.getJwtSecret();
  } catch (err) {
    console.error('Auth secret lookup failed:', err);
    return fail(res, 500, 'Server error.');
  }
  try {
    req.user = jwt.verify(token, secret);
    next();
  } catch {
    fail(res, 401, 'Please log in again.');
  }
}

const allow = (...roles) => (req, res, next) =>
  roles.includes(req.user.role) ? next() : fail(res, 403, 'You do not have permission for this action.');
const OWNER = allow('owner', 'admin');   // owner + system admin
const ANY = allow('owner', 'admin', 'staff');
const CUSTOMER = allow('customer');

const publicUser = (u) => ({
  id: u.id,
  fullName: u.fullName,
  email: u.email,
  role: u.role,
  phone: u.phone,
  avatarUrl: u.avatarUrl || '',
  hasPassword: !!u.passwordHash,
});

app.get('/api/health', (_req, res) => res.json({ status: 'ok', mode: process.env.VERCEL ? 'demo (Vercel)' : 'local' }));

app.get('/api/auth/firebase-config', (_req, res) => {
  if (!firebaseWebConfig) return fail(res, 503, 'Google Sign-In is not configured.');
  res.json(firebaseWebConfig);
});

app.post('/api/auth/google', asyncSafe(async (req, res) => {
  if (!firebaseWebConfig) return fail(res, 503, 'Google Sign-In is not configured.');
  const idToken = typeof req.body?.idToken === 'string' ? req.body.idToken.trim() : '';
  if (!idToken) return fail(res, 400, 'Google ID token is required.');
  let decoded;
  try {
    decoded = await verifyFirebaseIdToken(idToken);
  } catch {
    return fail(res, 401, 'Invalid or expired Google sign-in token.');
  }
  const email = str(decoded.email).toLowerCase();
  if (!email || decoded.email_verified !== true) {
    return fail(res, 401, 'A verified Google email address is required.');
  }
  const rawPic = str(decoded.picture);
  const avatarUrl = /^https:\/\//i.test(rawPic) ? rawPic : '';
  const uid = str(decoded.uid || decoded.sub) || null;
  let user = await db.findUserByEmail(email);
  if (user) {
    if (!user.isActive) return fail(res, 403, 'This account is inactive.');
    const patch = {};
    if (avatarUrl && user.avatarUrl !== avatarUrl) patch.avatarUrl = avatarUrl;
    if (uid && !user.uid) patch.uid = uid;
    if (Object.keys(patch).length) {
      user = (await db.updateUser(user.id, patch)) || user;
    }
  } else {
    user = await db.createUser({
      uid,
      fullName: str(decoded.name) || email.split('@')[0],
      email,
      passwordHash: null,
      authProvider: 'google',
      avatarUrl,
      role: 'customer',
      phone: '',
      isActive: true,
      createdAt: new Date().toISOString(),
    });
  }
  const token = await signAuthToken(user);
  res.json({ token, user: publicUser(user) });
}));

app.post('/api/auth/login', asyncSafe(async (req, res) => {
  const email = str(req.body.email).toLowerCase();
  const user = await db.findUserByEmail(email);
  if (!user || !user.isActive) return fail(res, 401, 'Invalid email or password.');
  if (!user.passwordHash) return fail(res, 401, 'This account uses Google Sign-In. Please continue with Google.');
  if (!bcrypt.compareSync(String(req.body.password || ''), user.passwordHash))
    return fail(res, 401, 'Invalid email or password.');
  const token = await signAuthToken(user);
  res.json({ token, user: publicUser(user) });
}));

app.post('/api/auth/register', asyncSafe(async (req, res) => {
  const b = req.body;
  const fullName = str(b.fullName);
  const email = str(b.email).toLowerCase();
  const password = String(b.password || '');
  if (!fullName || !/^\S+@\S+\.\S+$/.test(email) || password.length < 8)
    return fail(res, 400, 'Name, valid email and an 8+ character password are required.');
  if (!email.endsWith('@gmail.com'))
    return fail(res, 400, 'Customers must register with a @gmail.com email address.');
  const existing = await db.findUserByEmail(email);
  if (existing) return fail(res, 409, 'Email already in use.');
  const u = await db.createUser({
    fullName,
    email,
    passwordHash: bcrypt.hashSync(password, 10),
    role: 'customer',
    phone: str(b.phone),
    isActive: true,
    createdAt: new Date().toISOString(),
  });
  const token = await signAuthToken(u);
  res.status(201).json({ token, user: publicUser(u) });
}));

app.get('/api/auth/me', auth, asyncSafe(async (req, res) => {
  const u = await db.findUserById(req.user.id);
  u ? res.json(publicUser(u)) : fail(res, 404, 'User not found.');
}));

// ============================== public portal ==============================
app.get('/api/public/properties', asyncSafe(async (req, res) => {
  const { q = '', type = '', minPrice = '', maxPrice = '', occupants = '', onlyAvailable = '', amenity = '' } = req.query;
  const [allProperties, allRooms] = await Promise.all([db.listProperties(), db.listRooms()]);
  let list = allProperties.filter((p) => p.isPublished).map((p) => enrichProperty(p, allRooms));
  const needle = q.trim().toLowerCase();
  if (needle) list = list.filter((p) => [p.name, p.city, p.address].join(' ').toLowerCase().includes(needle));
  if (type) list = list.filter((p) => p.propertyType === type);
  if (minPrice) list = list.filter((p) => p.monthlyPrice >= num(minPrice));
  if (maxPrice) list = list.filter((p) => p.monthlyPrice <= num(maxPrice));
  if (amenity) list = list.filter((p) => (p.amenities || []).includes(amenity));
  if (onlyAvailable === 'true') list = list.filter((p) => p.availableRoomsCount > 0);
  if (occupants) {
    list = list.filter((p) => allRooms.some((r) => r.propertyId === p.id && r.status === 'Available' && r.availableBeds >= num(occupants)));
  }
  res.json(list);
}));

app.get('/api/public/properties/:id', asyncSafe(async (req, res) => {
  const [allProperties, allBuildings, allRooms] = await Promise.all([
    db.listProperties(),
    db.listBuildings(),
    db.listRooms(),
  ]);
  const p = allProperties.find((x) => x.id === num(req.params.id) && x.isPublished);
  if (!p) return fail(res, 404, 'Property not found.');
  res.json({
    ...enrichProperty(p, allRooms),
    buildings: allBuildings.filter((b) => b.propertyId === p.id),
    rooms: allRooms.filter((r) => r.propertyId === p.id),
  });
}));

const escHtml = (v) =>
  (mailer && typeof mailer.escHtml === 'function')
    ? mailer.escHtml(v)
    : String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

function sanitizeApplication(a) {
  const { confirmationToken, confirmationExpiresAt, ...rest } = a;
  return { ...rest, emailConfirmed: !!a.emailConfirmed };
}

function getAppBaseUrl(req) {
  const configured = str(process.env.APP_URL).replace(/\/+$/, '');
  if (configured) return configured;
  const proto = str(req.headers['x-forwarded-proto']).split(',')[0] || req.protocol || 'http';
  const host = str(req.headers['x-forwarded-host']).split(',')[0] || req.get('host');
  return host ? `${proto}://${host}` : 'http://localhost:3000';
}

function confirmationPageHtml({ ok, title, message, referenceNumber }) {
  const color = ok ? '#0f766e' : '#b42318';
  const badgeBg = ok ? '#e6f4f1' : '#fef3f2';
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width,initial-scale=1">
  <title>${escHtml(title)} — CasaBatangueño</title>
</head>
<body style="margin:0;min-height:100vh;display:grid;place-items:center;padding:24px;background:#f6f8f8;font-family:'DM Sans',Arial,sans-serif;color:#14211f;">
  <div style="width:100%;max-width:480px;background:#ffffff;border:1px solid #e2e8e8;border-radius:14px;padding:30px;box-shadow:0 8px 24px rgba(15,46,46,.08);">
    <div style="font-size:20px;font-weight:800;color:#0f2e2e;margin-bottom:18px;">Casa<span style="color:#0f766e;">Batangueño</span></div>
    <div style="display:inline-block;padding:6px 12px;border-radius:999px;background:${badgeBg};color:${color};font-size:13px;font-weight:700;margin-bottom:14px;">${escHtml(title)}</div>
    <p style="margin:0 0 18px;line-height:1.6;color:#273836;">${escHtml(message)}</p>
    ${referenceNumber ? `<div style="background:#f6f8f8;border:1px solid #e2e8e8;border-radius:10px;padding:12px 14px;margin-bottom:20px;font-size:14px;"><strong>Reference:</strong> ${escHtml(referenceNumber)}</div>` : ''}
    <a href="/" style="display:inline-block;background:#0f766e;color:#ffffff;text-decoration:none;font-weight:700;padding:11px 20px;border-radius:10px;">Back to CasaBatangueño</a>
  </div>
</body>
</html>`;
}

app.post('/api/public/applications', asyncSafe(async (req, res) => {
  const b = req.body;
  const allProps = await db.listProperties();
  const prop = allProps.find((p) => p.id === num(b.propertyId) && p.isPublished);
  if (!str(b.fullName) || !/^\S+@\S+\.\S+$/.test(str(b.email)) || !str(b.contactNumber) || !prop || !str(b.expectedMoveInDate))
    return fail(res, 400, 'Please complete name, valid email, contact number, property and move-in date.');
  let userId = null;
  const h = req.headers.authorization || '';
  if (h.startsWith('Bearer ')) {
    try {
      const secret = await db.getJwtSecret();
      const payload = jwt.verify(h.slice(7), secret);
      if (payload && payload.role === 'customer') {
        const cu = await db.findUserById(payload.id);
        if (cu && cu.role === 'customer' && cu.isActive) userId = cu.id;
      }
    } catch {}
  }
  const confirmationToken = crypto.randomBytes(24).toString('hex');
  const confirmationExpiresAt = new Date(Date.now() + 48 * 60 * 60 * 1000).toISOString();
  const appl = await db.createApplication({
    userId,
    fullName: str(b.fullName),
    email: str(b.email),
    contactNumber: str(b.contactNumber),
    propertyId: prop.id,
    preferredRoomType: str(b.preferredRoomType) || prop.propertyType,
    assignedRoomId: null,
    expectedMoveInDate: str(b.expectedMoveInDate),
    reservationDate: null,
    occupants: Math.max(1, num(b.occupants) || 1),
    message: str(b.message).slice(0, 500),
    status: 'Pending',
    emailConfirmed: false,
    emailConfirmedAt: null,
    confirmationToken,
    confirmationExpiresAt,
    createdAt: new Date().toISOString(),
  });

  const confirmUrl = `${getAppBaseUrl(req)}/api/public/applications/confirm?token=${encodeURIComponent(confirmationToken)}`;
  const mailResult = mailer
    ? await mailer.sendApplicationConfirmation({
        to: appl.email,
        fullName: appl.fullName,
        referenceNumber: appl.referenceNumber,
        propertyName: prop.name,
        expectedMoveInDate: appl.expectedMoveInDate,
        occupants: appl.occupants,
        confirmUrl,
      })
    : { sent: false, reason: 'not_configured' };

  res.status(201).json({
    referenceNumber: appl.referenceNumber,
    status: appl.status,
    email: appl.email,
    emailConfirmed: false,
    emailSent: !!mailResult.sent,
  });
}));

app.get('/api/public/applications/confirm', asyncSafe(async (req, res) => {
  const token = str(req.query.token);
  if (!token) {
    return res.status(400).send(confirmationPageHtml({
      ok: false,
      title: 'Invalid Confirmation Link',
      message: 'This confirmation link is missing a token.',
    }));
  }
  const appl = await db.findApplicationByToken(token);
  if (!appl) {
    return res.status(404).send(confirmationPageHtml({
      ok: false,
      title: 'Link Expired or Already Used',
      message: 'This confirmation link is invalid or has already been used.',
    }));
  }
  if (appl.confirmationExpiresAt && Date.parse(appl.confirmationExpiresAt) < Date.now()) {
    return res.status(410).send(confirmationPageHtml({
      ok: false,
      title: 'Confirmation Link Expired',
      message: 'This confirmation link has expired. Please request a new confirmation email from the rental application modal.',
      referenceNumber: appl.referenceNumber,
    }));
  }
  await db.updateApplication(appl.id, {
    emailConfirmed: true,
    emailConfirmedAt: new Date().toISOString(),
    confirmationToken: null,
    confirmationExpiresAt: null,
  });
  res.send(confirmationPageHtml({
    ok: true,
    title: 'Application Confirmed',
    message: `Thank you, ${appl.fullName}. Your rental application email has been confirmed and is now queued for review.`,
    referenceNumber: appl.referenceNumber,
  }));
}));

app.post('/api/public/applications/resend-confirmation', asyncSafe(async (req, res) => {
  const ref = str(req.body?.referenceNumber);
  const email = str(req.body?.email).toLowerCase();
  if (!ref || !email) return fail(res, 400, 'Reference number and email are required.');
  const [allApps, allProps] = await Promise.all([db.listApplications(), db.listProperties()]);
  let appl = allApps.find((a) => a.referenceNumber === ref && str(a.email).toLowerCase() === email);
  if (!appl) return fail(res, 404, 'Application not found.');
  if (appl.emailConfirmed) return res.json({ ok: true, alreadyConfirmed: true, emailSent: false });

  if (!appl.confirmationToken || (appl.confirmationExpiresAt && Date.parse(appl.confirmationExpiresAt) < Date.now())) {
    const confirmationToken = crypto.randomBytes(24).toString('hex');
    const confirmationExpiresAt = new Date(Date.now() + 48 * 60 * 60 * 1000).toISOString();
    appl = (await db.updateApplication(appl.id, { confirmationToken, confirmationExpiresAt })) || appl;
  }
  const prop = allProps.find((p) => p.id === appl.propertyId);
  const confirmUrl = `${getAppBaseUrl(req)}/api/public/applications/confirm?token=${encodeURIComponent(appl.confirmationToken)}`;
  const mailResult = mailer
    ? await mailer.sendApplicationConfirmation({
        to: appl.email,
        fullName: appl.fullName,
        referenceNumber: appl.referenceNumber,
        propertyName: prop ? prop.name : 'CasaBatangueño Rental',
        expectedMoveInDate: appl.expectedMoveInDate,
        occupants: appl.occupants,
        confirmUrl,
      })
    : { sent: false, reason: 'not_configured' };
  res.json({ ok: true, alreadyConfirmed: false, emailSent: !!mailResult.sent });
}));

// ============================== customer portal ==============================
app.get('/api/customer/applications', auth, CUSTOMER, asyncSafe(async (req, res) => {
  const st = await db.getSnapshot();
  const me = st.users.find((u) => u.id === req.user.id);
  const myEmail = me ? str(me.email).toLowerCase() : '';
  const list = st.applications
    .filter((a) => a.userId === req.user.id || (!a.userId && myEmail && str(a.email).toLowerCase() === myEmail))
    .map((a) => {
      const prop = st.properties.find((p) => p.id === a.propertyId);
      const room = a.assignedRoomId ? st.rooms.find((r) => r.id === a.assignedRoomId) : null;
      return {
        ...sanitizeApplication(a),
        propertyName: prop ? prop.name : '',
        roomNumber: room ? room.roomNumber : '',
      };
    });
  res.json(list);
}));

app.patch('/api/customer/applications/:id/cancel', auth, CUSTOMER, asyncSafe(async (req, res) => {
  const st = await db.getSnapshot();
  const a = st.applications.find((x) => x.id === num(req.params.id));
  if (!a) return fail(res, 404, 'Application not found.');
  const me = st.users.find((u) => u.id === req.user.id);
  const myEmail = me ? str(me.email).toLowerCase() : '';
  const owns = a.userId === req.user.id || (!a.userId && myEmail && str(a.email).toLowerCase() === myEmail);
  if (!owns) return fail(res, 403, 'You cannot cancel another user’s application.');
  if (!['Pending', 'Approved'].includes(a.status))
    return fail(res, 409, 'Only Pending or Approved applications can be cancelled.');
  const updated = await db.updateApplication(a.id, { status: 'Cancelled' }, true);
  res.json(sanitizeApplication(updated || { ...a, status: 'Cancelled' }));
}));

app.get('/api/customer/payments', auth, CUSTOMER, asyncSafe(async (req, res) => {
  const st = await db.getSnapshot();
  const me = st.users.find((u) => u.id === req.user.id);
  if (!me) return fail(res, 404, 'User not found.');
  const email = str(me.email).toLowerCase();
  const tenantIds = st.tenants
    .filter((t) => str(t.email).toLowerCase() === email)
    .map((t) => t.id);
  if (!tenantIds.length) return res.json([]);
  const list = st.payments
    .filter((p) => tenantIds.includes(p.tenantId))
    .map((p) => {
      const prop = st.properties.find((x) => x.id === p.propertyId);
      const room = p.roomId ? st.rooms.find((x) => x.id === p.roomId) : null;
      const tenant = st.tenants.find((x) => x.id === p.tenantId);
      return finishPayment({
        ...p,
        propertyName: prop ? prop.name : '',
        roomNumber: room ? room.roomNumber : '',
        tenantName: tenant ? tenant.fullName : me.fullName,
      });
    });
  res.json(list);
}));

app.put('/api/customer/profile', auth, CUSTOMER, asyncSafe(async (req, res) => {
  const u = await db.findUserById(req.user.id);
  if (!u) return fail(res, 404, 'User not found.');
  const fullName = str(req.body.fullName);
  if (!fullName) return fail(res, 400, 'Full name is required.');
  const updated = await db.updateUser(u.id, { fullName, phone: str(req.body.phone) });
  res.json(publicUser(updated || u));
}));

app.put('/api/customer/password', auth, CUSTOMER, asyncSafe(async (req, res) => {
  const u = await db.findUserById(req.user.id);
  if (!u) return fail(res, 404, 'User not found.');
  if (u.passwordHash && !bcrypt.compareSync(String(req.body.currentPassword || ''), u.passwordHash))
    return fail(res, 400, 'Current password is incorrect.');
  const nextPw = String(req.body.newPassword || '');
  if (nextPw.length < 8) return fail(res, 400, 'New password must be at least 8 characters.');
  await db.updateUser(u.id, { passwordHash: bcrypt.hashSync(nextPw, 10) });
  res.json({ ok: true, hasPassword: true });
}));

// ============================== dashboard ==============================
app.get('/api/dashboard/summary', auth, ANY, asyncSafe(async (req, res) => {
  const s = await db.getSnapshot();
  const r = getRange(req.query);
  const pays = s.payments.filter((p) => inRange(p.dueDate, r)).map((p) => finishPayment({ ...p }));
  const exps = s.expenses.filter((e) => inRange(e.expenseDate, r));
  const collected = sum(pays, (p) => p.amountPaid);
  const expenses = sum(exps, (e) => e.amount);
  const roomCount = (st) => s.rooms.filter((x) => x.status === st).length;
  const activeTenants = s.tenants.filter((t) => t.status === 'Active');

  const months = [...new Set([...pays.map((p) => p.dueDate.slice(0, 7)), ...exps.map((e) => e.expenseDate.slice(0, 7))])].sort();
  const incomeByMonth = months.map((m) => sum(pays.filter((p) => p.dueDate.startsWith(m)), (p) => p.amountPaid));
  const expenseByMonth = months.map((m) => sum(exps.filter((e) => e.expenseDate.startsWith(m)), (e) => e.amount));
  const statuses = ['Paid', 'Partial', 'Pending', 'Overdue'];

  res.json({
    kpis: {
      totalProperties: s.properties.length, totalBuildings: s.buildings.length, totalRooms: s.rooms.length,
      availableRooms: roomCount('Available'), occupiedRooms: roomCount('Occupied'), reservedRooms: roomCount('Reserved'),
      totalTenants: activeTenants.length,
      monthlyExpectedIncome: sum(activeTenants, (t) => t.monthlyRent),
      totalCollected: collected,
      pendingPayments: sum(pays.filter((p) => ['Pending', 'Partial'].includes(p.status)), (p) => p.remainingBalance),
      overduePayments: sum(pays.filter((p) => p.status === 'Overdue'), (p) => p.remainingBalance),
      monthlyExpenses: expenses, netIncome: collected - expenses,
    },
    charts: {
      months, incomeByMonth, expenseByMonth,
      occupancy: { labels: ['Available', 'Occupied', 'Reserved', 'Maintenance'], values: ['Available', 'Occupied', 'Reserved', 'Maintenance'].map(roomCount) },
      paymentStatus: { labels: statuses, values: statuses.map((st) => pays.filter((p) => p.status === st).length) },
      propertyPerformance: {
        labels: s.properties.map((p) => p.name),
        values: s.properties.map((p) => sum(pays.filter((x) => x.propertyId === p.id), (x) => x.amountPaid)),
      },
    },
  });
}));

// ============================== CRUD modules ==============================
const byId = (list, id) => list.find((x) => x.id === num(id));

// ---- properties
app.get('/api/properties', auth, ANY, asyncSafe(async (_req, res) => {
  const [props, rooms] = await Promise.all([db.listProperties(), db.listRooms()]);
  res.json(props.map((p) => enrichProperty(p, rooms)));
}));

function readPropertyFields(b, base = {}) {
  const lines = (v) => (Array.isArray(v) ? v : String(v || '').split('\n')).map((x) => x.trim()).filter(Boolean);
  return {
    name: str(b.name),
    propertyType: str(b.propertyType),
    address: str(b.address),
    city: str(b.city) || 'Batangas City',
    latitude: num(b.latitude),
    longitude: num(b.longitude),
    description: str(b.description),
    monthlyPrice: num(b.monthlyPrice),
    amenities: lines(b.amenities),
    houseRules: lines(b.houseRules),
    contactPhone: str(b.contactPhone),
    contactEmail: str(b.contactEmail),
    images: lines(b.images).length ? lines(b.images) : base.images || ['/images/hero_modern_apartments_1795079065543.jpg'],
    isPublished: b.isPublished === undefined ? base.isPublished !== false : !!b.isPublished,
  };
}

app.post('/api/properties', auth, OWNER, asyncSafe(async (req, res) => {
  const fields = readPropertyFields(req.body);
  if (!fields.name || !fields.propertyType || !fields.address) return fail(res, 400, 'Name, type and address are required.');
  const p = await db.createProperty({ ...fields, ownerId: req.user.id, createdAt: new Date().toISOString() });
  res.status(201).json(p);
}));

app.put('/api/properties/:id', auth, OWNER, asyncSafe(async (req, res) => {
  const props = await db.listProperties();
  const existing = byId(props, req.params.id);
  if (!existing) return fail(res, 404, 'Property not found.');
  const patch = readPropertyFields(req.body, existing);
  if (!patch.name || !patch.propertyType || !patch.address) return fail(res, 400, 'Name, type and address are required.');
  const updated = await db.updateProperty(existing.id, patch);
  res.json(updated);
}));

app.patch('/api/properties/:id/publish', auth, OWNER, asyncSafe(async (req, res) => {
  const props = await db.listProperties();
  const existing = byId(props, req.params.id);
  if (!existing) return fail(res, 404, 'Property not found.');
  const updated = await db.updateProperty(existing.id, { isPublished: !existing.isPublished });
  res.json(updated);
}));

app.delete('/api/properties/:id', auth, OWNER, asyncSafe(async (req, res) => {
  const id = num(req.params.id);
  const tenants = await db.listTenants();
  if (tenants.some((t) => t.propertyId === id && t.status === 'Active')) return fail(res, 409, 'Property has active tenants.');
  await db.deletePropertyCascade(id);
  res.json({ ok: true });
}));

// ---- buildings
app.get('/api/buildings', auth, ANY, asyncSafe(async (_req, res) => {
  res.json(await db.listBuildings());
}));

app.post('/api/buildings', auth, OWNER, asyncSafe(async (req, res) => {
  const b = req.body;
  const props = await db.listProperties();
  if (!byId(props, b.propertyId) || !str(b.name)) return fail(res, 400, 'Property and name are required.');
  const row = await db.createBuilding({
    propertyId: num(b.propertyId),
    name: str(b.name),
    floors: Math.max(1, num(b.floors)),
    description: str(b.description),
    createdAt: new Date().toISOString(),
  });
  res.status(201).json(row);
}));

app.put('/api/buildings/:id', auth, OWNER, asyncSafe(async (req, res) => {
  const buildings = await db.listBuildings();
  const existing = byId(buildings, req.params.id);
  if (!existing) return fail(res, 404, 'Building not found.');
  const updated = await db.updateBuilding(existing.id, {
    name: str(req.body.name) || existing.name,
    floors: Math.max(1, num(req.body.floors)),
    description: str(req.body.description),
  });
  res.json(updated);
}));

app.delete('/api/buildings/:id', auth, OWNER, asyncSafe(async (req, res) => {
  const id = num(req.params.id);
  const rooms = await db.listRooms();
  if (rooms.some((r) => r.buildingId === id)) return fail(res, 409, 'Delete or move the rooms in this building first.');
  await db.deleteBuilding(id);
  res.json({ ok: true });
}));

// ---- rooms
app.get('/api/rooms', auth, ANY, asyncSafe(async (_req, res) => {
  res.json(await db.listRooms());
}));

function readRoomFields(b, buildings, base = {}) {
  const building = byId(buildings, b.buildingId);
  return {
    propertyId: building ? building.propertyId : base.propertyId,
    buildingId: building ? building.id : base.buildingId,
    buildingName: building ? building.name : (base.buildingName || ''),
    floorNumber: num(b.floorNumber) || 1,
    roomNumber: str(b.roomNumber),
    roomType: str(b.roomType),
    capacity: Math.max(1, num(b.capacity)),
    monthlyPrice: num(b.monthlyPrice),
    status: str(b.status) || 'Available',
    description: str(b.description),
    images: base.images || [],
  };
}

app.post('/api/rooms', auth, ANY, asyncSafe(async (req, res) => {
  const [buildings, rooms] = await Promise.all([db.listBuildings(), db.listRooms()]);
  const fields = readRoomFields(req.body, buildings);
  if (!fields.buildingId || !fields.roomNumber) return fail(res, 400, 'Building and room number are required.');
  if (rooms.some((r) => r.buildingId === fields.buildingId && r.roomNumber === fields.roomNumber))
    return fail(res, 409, 'Room number already exists in this building.');
  const room = await db.createRoom({
    ...fields,
    occupiedBeds: 0,
    availableBeds: fields.capacity,
  });
  res.status(201).json(room);
}));

app.put('/api/rooms/:id', auth, ANY, asyncSafe(async (req, res) => {
  const [buildings, rooms] = await Promise.all([db.listBuildings(), db.listRooms()]);
  const existing = byId(rooms, req.params.id);
  if (!existing) return fail(res, 404, 'Room not found.');
  const next = readRoomFields(req.body, buildings, existing);
  if (next.capacity < existing.occupiedBeds) return fail(res, 409, 'Capacity cannot be lower than current occupants.');
  const updated = await db.updateRoom(existing.id, next);
  res.json(updated);
}));

app.delete('/api/rooms/:id', auth, OWNER, asyncSafe(async (req, res) => {
  const id = num(req.params.id);
  const tenants = await db.listTenants();
  if (tenants.some((t) => t.roomId === id && t.status === 'Active')) return fail(res, 409, 'Room has active tenants.');
  await db.deleteRoom(id);
  res.json({ ok: true });
}));

// ---- tenants
app.get('/api/tenants', auth, ANY, asyncSafe(async (_req, res) => {
  res.json(await db.listTenants());
}));

function checkRoomSpace(rooms, tenants, roomId, ignoreTenantId) {
  if (!roomId) return null;
  const room = byId(rooms, roomId);
  if (!room) return 'Room not found.';
  if (room.status === 'Maintenance') return 'Room is under maintenance.';
  const used = tenants.filter((t) => t.roomId === room.id && t.status === 'Active' && t.id !== ignoreTenantId).length;
  return used >= room.capacity ? `Room ${room.roomNumber} is full (capacity ${room.capacity}).` : null;
}

function readTenantFields(b, rooms) {
  const room = byId(rooms, b.roomId);
  return {
    fullName: str(b.fullName),
    email: str(b.email),
    contactNumber: str(b.contactNumber),
    address: str(b.address),
    emergencyContact: str(b.emergencyContact),
    propertyId: room ? room.propertyId : num(b.propertyId),
    roomId: room ? room.id : null,
    moveInDate: str(b.moveInDate) || today(),
    moveOutDate: str(b.moveOutDate) || null,
    monthlyRent: num(b.monthlyRent) || (room ? room.monthlyPrice : 0),
    securityDeposit: num(b.securityDeposit),
    status: str(b.status) || 'Active',
  };
}

app.post('/api/tenants', auth, ANY, asyncSafe(async (req, res) => {
  const [rooms, tenants] = await Promise.all([db.listRooms(), db.listTenants()]);
  const fields = readTenantFields(req.body, rooms);
  if (!fields.fullName || !fields.propertyId) return fail(res, 400, 'Name and room/property are required.');
  const err = fields.status === 'Active' && checkRoomSpace(rooms, tenants, fields.roomId);
  if (err) return fail(res, 409, err);
  const t = await db.createTenant({ ...fields, createdAt: new Date().toISOString() });
  res.status(201).json(t);
}));

app.put('/api/tenants/:id', auth, ANY, asyncSafe(async (req, res) => {
  const [rooms, tenants] = await Promise.all([db.listRooms(), db.listTenants()]);
  const existing = byId(tenants, req.params.id);
  if (!existing) return fail(res, 404, 'Tenant not found.');
  const fields = readTenantFields(req.body, rooms);
  const err = fields.status === 'Active' && checkRoomSpace(rooms, tenants, fields.roomId, existing.id);
  if (err) return fail(res, 409, err);
  const updated = await db.updateTenant(existing.id, fields);
  res.json(updated);
}));

app.post('/api/tenants/:id/move-out', auth, ANY, asyncSafe(async (req, res) => {
  const tenants = await db.listTenants();
  const existing = byId(tenants, req.params.id);
  if (!existing) return fail(res, 404, 'Tenant not found.');
  const updated = await db.updateTenant(existing.id, { status: 'Former Tenant', moveOutDate: today() });
  res.json(updated);
}));

app.delete('/api/tenants/:id', auth, OWNER, asyncSafe(async (req, res) => {
  await db.deleteTenant(num(req.params.id));
  res.json({ ok: true });
}));

// ---- applications
app.get('/api/applications', auth, ANY, asyncSafe(async (_req, res) => {
  const apps = await db.listApplications();
  res.json(apps.map(sanitizeApplication));
}));

app.patch('/api/applications/:id/status', auth, ANY, asyncSafe(async (req, res) => {
  const [apps, rooms] = await Promise.all([db.listApplications(), db.listRooms()]);
  const a = byId(apps, req.params.id);
  const { status, assignedRoomId, reservationDate } = req.body;
  if (!a) return fail(res, 404, 'Application not found.');
  if (!['Pending', 'Approved', 'Rejected', 'Reserved', 'Completed', 'Cancelled'].includes(status)) return fail(res, 400, 'Invalid status.');
  const roomId = assignedRoomId ? num(assignedRoomId) : a.assignedRoomId;
  if (['Approved', 'Reserved'].includes(status) && roomId) {
    const room = byId(rooms, roomId);
    if (!room || room.status === 'Maintenance' || room.availableBeds < 1) return fail(res, 409, 'That room is not available.');
    const clash = apps.find((x) => x.id !== a.id && x.assignedRoomId === roomId && ['Approved', 'Reserved'].includes(x.status) && room.capacity === 1);
    if (clash) return fail(res, 409, `Room already reserved by ${clash.referenceNumber}.`);
  }
  const updated = await db.updateApplication(a.id, {
    status,
    assignedRoomId: roomId || null,
    reservationDate: str(reservationDate) || a.reservationDate || (status === 'Reserved' ? today() : null),
  }, true);
  res.json(sanitizeApplication(updated || a));
}));

app.post('/api/applications/:id/convert', auth, ANY, asyncSafe(async (req, res) => {
  const [apps, rooms, tenants] = await Promise.all([db.listApplications(), db.listRooms(), db.listTenants()]);
  const a = byId(apps, req.params.id);
  if (!a) return fail(res, 404, 'Application not found.');
  if (a.status === 'Completed') return fail(res, 409, 'Already converted.');
  const room = byId(rooms, a.assignedRoomId);
  if (!room) return fail(res, 400, 'Assign a room before converting.');
  const err = checkRoomSpace(rooms, tenants, room.id);
  if (err) return fail(res, 409, err);
  const t = await db.convertApplicationToTenant(a.id, {
    fullName: a.fullName,
    email: a.email,
    contactNumber: a.contactNumber,
    address: '',
    emergencyContact: '',
    propertyId: room.propertyId,
    roomId: room.id,
    moveInDate: a.expectedMoveInDate,
    moveOutDate: null,
    monthlyRent: room.monthlyPrice,
    securityDeposit: room.monthlyPrice,
    status: 'Active',
    createdAt: new Date().toISOString(),
  });
  res.status(201).json(t);
}));

// ---- payments
app.get('/api/payments', auth, ANY, asyncSafe(async (_req, res) => {
  const pays = await db.listPayments();
  res.json(pays.map((p) => finishPayment({ ...p })));
}));

app.post('/api/payments', auth, ANY, asyncSafe(async (req, res) => {
  const b = req.body;
  const [tenants, pays] = await Promise.all([db.listTenants(), db.listPayments()]);
  const t = byId(tenants, b.tenantId);
  if (!t) return fail(res, 400, 'Choose a tenant.');
  const month = str(b.billingMonth);
  if (!/^\d{4}-\d{2}$/.test(month)) return fail(res, 400, 'Billing month must be YYYY-MM.');
  if (pays.some((p) => p.tenantId === t.id && p.billingMonth === month))
    return fail(res, 409, 'A payment record for this tenant and month already exists. Edit it instead.');
  const amountDue = num(b.amountDue) || t.monthlyRent;
  const amountPaid = num(b.amountPaid);
  const dueDate = str(b.dueDate) || `${month}-05`;
  const created = await db.createPayment({
    tenantId: t.id,
    propertyId: t.propertyId,
    roomId: t.roomId,
    billingMonth: month,
    dueDate,
    paymentDate: amountPaid > 0 ? str(b.paymentDate) || today() : null,
    amountDue,
    amountPaid,
    remainingBalance: Math.max(0, amountDue - amountPaid),
    paymentMethod: str(b.paymentMethod) || 'Cash',
    status: 'Pending',
    notes: str(b.notes),
  }, finishPayment);
  res.status(201).json(created);
}));

app.put('/api/payments/:id', auth, ANY, asyncSafe(async (req, res) => {
  const pays = await db.listPayments();
  const p = byId(pays, req.params.id);
  if (!p) return fail(res, 404, 'Payment not found.');
  const b = req.body;
  const next = finishPayment({
    ...p,
    amountDue: num(b.amountDue) || p.amountDue,
    amountPaid: num(b.amountPaid),
    paymentMethod: str(b.paymentMethod) || p.paymentMethod,
    dueDate: str(b.dueDate) || p.dueDate,
    paymentDate: num(b.amountPaid) > 0 ? str(b.paymentDate) || p.paymentDate || today() : null,
    notes: str(b.notes),
  });
  const updated = await db.updatePayment(p.id, {
    amountDue: next.amountDue,
    amountPaid: next.amountPaid,
    remainingBalance: next.remainingBalance,
    status: next.status,
    paymentMethod: next.paymentMethod,
    dueDate: next.dueDate,
    paymentDate: next.paymentDate,
    notes: next.notes,
  });
  res.json(updated || next);
}));

// ---- expenses
app.get('/api/expenses', auth, ANY, asyncSafe(async (_req, res) => {
  res.json(await db.listExpenses());
}));

function readExpenseFields(b) {
  return {
    propertyId: num(b.propertyId),
    category: str(b.category) || 'Other Expenses',
    description: str(b.description),
    amount: num(b.amount),
    expenseDate: str(b.expenseDate) || today(),
    paymentMethod: str(b.paymentMethod) || 'Cash',
    receiptReference: str(b.receiptReference),
  };
}

app.post('/api/expenses', auth, ANY, asyncSafe(async (req, res) => {
  const fields = readExpenseFields(req.body);
  const props = await db.listProperties();
  if (!byId(props, fields.propertyId) || !fields.description || fields.amount <= 0)
    return fail(res, 400, 'Property, description and a positive amount are required.');
  const e = await db.createExpense({ ...fields, createdAt: new Date().toISOString() });
  res.status(201).json(e);
}));

app.put('/api/expenses/:id', auth, ANY, asyncSafe(async (req, res) => {
  const expenses = await db.listExpenses();
  const existing = byId(expenses, req.params.id);
  if (!existing) return fail(res, 404, 'Expense not found.');
  const fields = readExpenseFields(req.body);
  const updated = await db.updateExpense(existing.id, fields);
  res.json(updated);
}));

app.delete('/api/expenses/:id', auth, OWNER, asyncSafe(async (req, res) => {
  await db.deleteExpense(num(req.params.id));
  res.json({ ok: true });
}));

// ============================== reports ==============================
app.get('/api/reports/financial', auth, ANY, asyncSafe(async (req, res) => {
  const r = getRange(req.query);
  const st = await db.getSnapshot();
  const pays = st.payments.filter((p) => inRange(p.dueDate, r)).map((p) => finishPayment({ ...p }));
  const exps = st.expenses.filter((e) => inRange(e.expenseDate, r));
  const collected = sum(pays, (p) => p.amountPaid);
  const expenses = sum(exps, (e) => e.amount);
  const occupied = st.rooms.filter((x) => x.status === 'Occupied').length;
  res.json({
    range: r,
    summary: { expectedIncome: sum(pays, (p) => p.amountDue), collected, outstanding: sum(pays, (p) => p.remainingBalance), expenses, netIncome: collected - expenses },
    occupancy: {
      totalRooms: st.rooms.length, occupied, available: st.rooms.filter((x) => x.status === 'Available').length,
      reserved: st.rooms.filter((x) => x.status === 'Reserved').length,
      percent: st.rooms.length ? Math.round((occupied / st.rooms.length) * 100) : 0,
    },
    byProperty: st.properties.map((p) => ({ name: p.name, income: sum(pays.filter((x) => x.propertyId === p.id), (x) => x.amountPaid), expenses: sum(exps.filter((x) => x.propertyId === p.id), (x) => x.amount) })),
    byCategory: [...new Set(exps.map((e) => e.category))].map((c) => ({ category: c, amount: sum(exps.filter((e) => e.category === c), (e) => e.amount) })),
    byTenant: st.tenants.map((t) => ({ name: t.fullName, paid: sum(pays.filter((p) => p.tenantId === t.id), (p) => p.amountPaid), balance: sum(pays.filter((p) => p.tenantId === t.id), (p) => p.remainingBalance) })).filter((x) => x.paid || x.balance),
  });
}));

// ============================== users (admin) + demo reset ==============================
app.get('/api/users', auth, allow('admin'), asyncSafe(async (_req, res) => {
  const users = await db.listUsers();
  res.json(users.map(publicUser));
}));

app.post('/api/users', auth, allow('admin'), asyncSafe(async (req, res) => {
  const b = req.body;
  const email = str(b.email).toLowerCase();
  if (!str(b.fullName) || !/^\S+@\S+\.\S+$/.test(email) || String(b.password || '').length < 8)
    return fail(res, 400, 'Name, valid email and an 8+ character password are required.');
  const existing = await db.findUserByEmail(email);
  if (existing) return fail(res, 409, 'Email already in use.');
  const u = await db.createUser({
    fullName: str(b.fullName),
    email,
    passwordHash: bcrypt.hashSync(b.password, 10),
    role: ['owner', 'admin', 'staff', 'customer'].includes(b.role) ? b.role : 'staff',
    phone: str(b.phone),
    isActive: true,
    createdAt: new Date().toISOString(),
  });
  res.status(201).json(publicUser(u));
}));

app.post('/api/demo/reset', auth, OWNER, asyncSafe(async (_req, res) => {
  await db.reset();
  res.json({ ok: true });
}));

app.use('/api', (_q, res) => fail(res, 404, 'Unknown API route.'));
app.use((err, _req, res, _next) => {
  console.error('Unhandled Express error:', err);
  if (err && err.type === 'entity.parse.failed') return fail(res, 400, 'Invalid JSON request body.');
  fail(res, err?.status || 500, 'Server error.');
});
module.exports = app;
