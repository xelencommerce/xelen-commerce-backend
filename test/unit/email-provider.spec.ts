import { randomBytes } from 'node:crypto';
import { jest } from '@jest/globals';
import { Configuration, parseEnvironment } from '../../src/config/environment.js';
import {
  DeliveryService,
  EmailDeliveryError,
} from '../../src/infrastructure/email/delivery.service.js';
import {
  encryptedEmailPayload,
  emailMessageSchema,
  publicSetupOrigin,
} from '../../src/infrastructure/email/email-message.js';
import { CryptoService } from '../../src/infrastructure/security/crypto.service.js';
import { emailTemplate } from '../../src/infrastructure/email/email-template.js';
function config(patch: Record<string, string> = {}) {
  const values = parseEnvironment({
    DATABASE_URL: 'postgresql://xelen_app:test@localhost/xelen_test',
    JWT_ACCESS_SECRET: randomBytes(64).toString('hex'),
    JWT_REFRESH_SECRET: randomBytes(64).toString('hex'),
    TOKEN_HASH_SECRET: randomBytes(64).toString('hex'),
    MFA_ENCRYPTION_KEY: randomBytes(32).toString('base64'),
    EMAIL_PROVIDER: 'brevo',
    BREVO_API_KEY: 'fixture-key',
    EMAIL_FROM: 'sender@example.test',
    ...patch,
  });
  const result = Object.create(Configuration.prototype) as Configuration;
  Object.defineProperty(result, 'values', { value: values });
  return result;
}
const originalFetch = globalThis.fetch;
afterEach(() => {
  globalThis.fetch = originalFetch;
});
describe('Brevo delivery through the existing provider abstraction', () => {
  test('requires a backend key and keeps disabled SMS unavailable', () => {
    expect(() => config({ BREVO_API_KEY: '' })).toThrow('BREVO_API_KEY');
    expect(() => new DeliveryService(config()).requireSms()).toThrow(
      'SMS delivery is not configured',
    );
  });
  test('uses the authorized HTTPS API, sender, fragment link, and bounded timeout', async () => {
    const transport = jest
      .fn<typeof fetch>()
      .mockResolvedValue(
        new Response(JSON.stringify({ messageId: 'fixture-message' }), { status: 201 }),
      );
    globalThis.fetch = transport;
    await new DeliveryService(config()).email(
      'recipient@example.test',
      'verify-email',
      'v'.repeat(43),
    );
    expect(transport).toHaveBeenCalledTimes(1);
    const [url, options] = transport.mock.calls[0]!;
    expect(url).toBe('https://api.brevo.com/v3/smtp/email');
    expect(options?.redirect).toBe('error');
    expect(options?.signal).toBeInstanceOf(AbortSignal);
    const payload = JSON.parse(String(options?.body)) as {
      sender: { email: string };
      to: { email: string }[];
      htmlContent: string;
      textContent: string;
    };
    expect(payload.sender.email).toBe('sender@example.test');
    expect(payload.to[0]?.email).toBe('recipient@example.test');
    expect(payload.htmlContent).toContain('/verify-email#token=');
    expect(payload.textContent).toContain('1 hour');
    expect(payload.textContent).not.toContain('?token=');
  });
  test('sanitizes provider rejections and honors rate-limit timing', async () => {
    globalThis.fetch = jest.fn<typeof fetch>().mockResolvedValue(
      new Response('private provider diagnostics', {
        status: 429,
        headers: { 'Retry-After': '12' },
      }),
    );
    await expect(
      new DeliveryService(config()).email(
        'recipient@example.test',
        'reset-password',
        'r'.repeat(43),
      ),
    ).rejects.toMatchObject({
      code: 'EMAIL_UNAVAILABLE',
      retryable: true,
      details: { retryAfter: 12 },
    });
    globalThis.fetch = jest
      .fn<typeof fetch>()
      .mockResolvedValue(new Response('private credentials', { status: 401 }));
    try {
      await new DeliveryService(config()).email(
        'recipient@example.test',
        'reset-password',
        'r'.repeat(43),
      );
      throw new Error('Expected rejection');
    } catch (error) {
      expect(error).toBeInstanceOf(EmailDeliveryError);
      expect(String(error)).not.toContain('private credentials');
      expect((error as EmailDeliveryError).retryable).toBe(false);
    }
  });
  test('password-reset templates expire and contain no account-enumeration data', () => {
    const result = emailTemplate('https://app.example.test', 'reset-password', 'r'.repeat(43));
    expect(result.text).toContain('15 minutes');
    expect(result.html).toContain('/reset-password#token=');
  });
  test('administrator setup messages keep the reviewed HTTPS origin even on a localhost worker', async () => {
    const crypto = new CryptoService(config());
    for (const purpose of ['admin-invitation', 'admin-mfa-reset'] as const) {
      const payload = encryptedEmailPayload(
        crypto,
        'recipient@example.test',
        purpose,
        's'.repeat(43),
        'https://app.example.test',
      );
      expect(payload).not.toContain('recipient');
      const message = emailMessageSchema.parse(JSON.parse(crypto.decrypt(payload)));
      expect(message.origin).toBe('https://app.example.test');
      const transport = jest
        .fn<typeof fetch>()
        .mockResolvedValue(new Response('{}', { status: 201 }));
      globalThis.fetch = transport;
      await new DeliveryService(config()).email(
        message.to,
        message.purpose,
        message.token,
        message.origin,
      );
      const body = JSON.parse(String(transport.mock.calls[0]?.[1]?.body)) as {
        textContent: string;
      };
      expect(body.textContent).toContain('https://app.example.test/super-admin/setup#token=');
      expect(body.textContent).toContain('24 hours');
      expect(body.textContent).not.toContain('localhost');
    }
    for (const origin of [
      'http://app.example.test',
      'https://localhost',
      'https://app.example.test/path',
      'https://user:secret@app.example.test',
    ])
      expect(() => publicSetupOrigin(origin)).toThrow();
    expect(() =>
      encryptedEmailPayload(crypto, 'recipient@example.test', 'admin-invitation', 's'.repeat(43)),
    ).toThrow();
  });
  test('an explicit delivery preflight contains no setup or authentication credential', async () => {
    const transport = jest
      .fn<typeof fetch>()
      .mockResolvedValue(new Response('{}', { status: 201 }));
    globalThis.fetch = transport;
    await new DeliveryService(config()).deliveryCheck('recipient@example.test');
    const body = JSON.parse(String(transport.mock.calls[0]?.[1]?.body)) as {
      textContent: string;
      htmlContent: string;
    };
    expect(body.textContent).toContain('No account has been changed');
    expect(body.textContent).not.toContain('token=');
    expect(body.htmlContent).not.toContain('href=');
  });
});
