import { z } from 'zod';
import type { CryptoService } from '../security/crypto.service.js';

export const emailPurposes = [
  'verify-email',
  'reset-password',
  'admin-invitation',
  'admin-mfa-reset',
] as const;
export type EmailPurpose = (typeof emailPurposes)[number];
export const emailTokenKinds = {
  'verify-email': { purpose: 'EMAIL_VERIFICATION', domain: 'email-verification' },
  'reset-password': { purpose: 'PASSWORD_RESET', domain: 'password-reset' },
  'admin-invitation': { purpose: 'ADMIN_INVITATION', domain: 'admin-invitation' },
  'admin-mfa-reset': { purpose: 'ADMIN_MFA_RESET', domain: 'admin-mfa-reset' },
} as const;

export function publicSetupOrigin(value: string): string {
  const origin = new URL(value);
  if (
    origin.protocol !== 'https:' ||
    origin.origin !== value ||
    origin.username ||
    origin.password ||
    ['localhost', '127.0.0.1', '[::1]'].includes(origin.hostname)
  )
    throw new Error('Administrator invitations require the reviewed public HTTPS frontend origin.');
  return value;
}
export const emailMessageSchema = z
  .object({
    to: z.email(),
    purpose: z.enum(emailPurposes),
    token: z.string().regex(/^[A-Za-z0-9_-]{43}$/),
    origin: z.string().optional(),
  })
  .superRefine((message, context) => {
    if (message.purpose.startsWith('admin-')) {
      try {
        publicSetupOrigin(message.origin ?? '');
      } catch {
        context.addIssue({ code: 'custom', message: 'Public setup origin required.' });
      }
    }
  });
export function encryptedEmailPayload(
  crypto: CryptoService,
  to: string,
  purpose: EmailPurpose,
  token: string,
  origin?: string,
) {
  return crypto.encrypt(
    JSON.stringify(emailMessageSchema.parse({ to, purpose, token, ...(origin ? { origin } : {}) })),
  );
}
