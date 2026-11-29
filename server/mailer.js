/**
 * mailer.js - transactional email delivery via Nodemailer (SMTP).
 * Reads SMTP credentials exclusively from environment variables.
 */
const nodemailer = require('nodemailer');

const escHtml = (v) =>
  String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

function isMailerConfigured() {
  if (process.env.SMTP_URL) return true;
  return Boolean(process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS);
}

function createTransporter() {
  if (process.env.SMTP_URL) {
    return nodemailer.createTransport(process.env.SMTP_URL);
  }
  const port = Number(process.env.SMTP_PORT) || 587;
  const secure = process.env.SMTP_SECURE === 'true' || port === 465;
  return nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port,
    secure,
    auth: {
      user: process.env.SMTP_USER,
      pass: process.env.SMTP_PASS,
    },
  });
}

async function sendApplicationConfirmation({
  to,
  fullName,
  referenceNumber,
  propertyName,
  expectedMoveInDate,
  occupants,
  confirmUrl,
}) {
  if (!isMailerConfigured()) {
    return { sent: false, reason: 'not_configured' };
  }
  if (!/^https?:\/\//i.test(String(confirmUrl || ''))) {
    return { sent: false, reason: 'invalid_url' };
  }

  const from = process.env.SMTP_FROM || `CasaBatangueño <${process.env.SMTP_USER || 'no-reply@casabatangueno.local'}>`;
  const subject = `Confirm your CasaBatangueño rental application (${referenceNumber})`;

  const text = [
    `Hello ${fullName},`,
    '',
    `Thank you for applying to ${propertyName} on CasaBatangueño.`,
    `Reference number: ${referenceNumber}`,
    `Expected move-in date: ${expectedMoveInDate}`,
    `Occupants: ${occupants}`,
    '',
    'Please confirm your rental application by opening the link below:',
    confirmUrl,
    '',
    'This confirmation link expires in 48 hours. If you did not submit this application, you can safely ignore this email.',
  ].join('\n');

  const html = `<!doctype html>
<html>
  <body style="margin:0;padding:24px;background:#f6f8f8;font-family:'DM Sans',Arial,sans-serif;color:#14211f;">
    <div style="max-width:540px;margin:0 auto;background:#ffffff;border:1px solid #e2e8e8;border-radius:14px;padding:28px;">
      <div style="font-size:20px;font-weight:800;color:#0f2e2e;margin-bottom:14px;">Casa<span style="color:#0f766e;">Batangueño</span></div>
      <h2 style="margin:0 0 10px;font-size:20px;color:#0f2e2e;">Confirm your rental application</h2>
      <p style="margin:0 0 16px;line-height:1.5;">Hello <strong>${escHtml(fullName)}</strong>,</p>
      <p style="margin:0 0 16px;line-height:1.5;">We received your rental application for <strong>${escHtml(propertyName)}</strong>. Please confirm your email address so our team can proceed with your review.</p>
      <div style="background:#f6f8f8;border:1px solid #e2e8e8;border-radius:10px;padding:14px 16px;margin-bottom:20px;font-size:14px;line-height:1.6;">
        <div><strong>Reference:</strong> ${escHtml(referenceNumber)}</div>
        <div><strong>Property:</strong> ${escHtml(propertyName)}</div>
        <div><strong>Expected move-in:</strong> ${escHtml(expectedMoveInDate)}</div>
        <div><strong>Occupants:</strong> ${escHtml(occupants)}</div>
      </div>
      <p style="margin:0 0 22px;">
        <a href="${escHtml(confirmUrl)}" style="display:inline-block;background:#0f766e;color:#ffffff;text-decoration:none;font-weight:700;padding:12px 22px;border-radius:10px;">Confirm Application</a>
      </p>
      <p style="margin:0;font-size:12.5px;color:#5b6b69;line-height:1.5;">This link expires in 48 hours. If the button does not work, copy and paste this link into your browser:<br><a href="${escHtml(confirmUrl)}" style="color:#0f766e;word-break:break-all;">${escHtml(confirmUrl)}</a></p>
    </div>
  </body>
</html>`;

  try {
    const transporter = createTransporter();
    const info = await transporter.sendMail({ from, to, subject, text, html });
    return { sent: true, messageId: info.messageId };
  } catch (err) {
    console.error('Application confirmation email failed:', err.message);
    return { sent: false, reason: 'send_failed' };
  }
}

module.exports = { isMailerConfigured, sendApplicationConfirmation, escHtml };
