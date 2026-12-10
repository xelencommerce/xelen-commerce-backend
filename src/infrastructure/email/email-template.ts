import type { EmailPurpose } from './email-message.js';
/** Tokens travel in fragments so they do not enter hosting request URLs or referrers. */
export function emailTemplate(origin: string, purpose: EmailPurpose, token: string) {
  const verification = purpose === 'verify-email';
  const admin = purpose.startsWith('admin-');
  const title = admin
    ? 'Set up your Super Admin access'
    : verification
      ? 'Verify your email address'
      : 'Reset your password';
  const subject = admin
    ? 'Set up your Xelen Commerce Super Admin access'
    : verification
      ? 'Verify your Xelen Commerce email'
      : 'Reset your Xelen Commerce password';
  const link = `${origin}/${admin ? 'super-admin/setup' : purpose}#token=${encodeURIComponent(token)}`;
  const expiry = admin ? '24 hours' : verification ? '1 hour' : '15 minutes';
  const text = `${title}\n\nContinue securely: ${link}\n\nThis single-use link expires in ${expiry}. If you did not request this, ignore this message. Never share this link.\n\nXelen Commerce`;
  const safeLink = link.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
  const html = `<html><body style="font-family:Arial,sans-serif;color:#111;background:#f3f6f4;padding:32px"><main style="background:white;border-radius:16px;padding:32px;max-width:520px;margin:auto"><p style="font-weight:bold">Xelen Commerce</p><h1 style="font-size:26px">${title}</h1><p>Use the button below to continue securely.</p><p style="margin:28px 0"><a href="${safeLink}" style="background:#111;color:#fff;padding:14px 22px;border-radius:10px;text-decoration:none">${title}</a></p><p>This single-use link expires in ${expiry}.</p><p>If you did not request this, ignore this message. Never share this link.</p></main></body></html>`;
  return { subject, text, html };
}
