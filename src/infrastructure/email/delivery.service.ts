import { Injectable } from '@nestjs/common';
import { createTransport } from 'nodemailer';
import { Configuration } from '../../config/environment.js';
import { ApiError } from '../../common/exceptions/api-error.js';
import { publicSetupOrigin, type EmailPurpose } from './email-message.js';
import { emailTemplate } from './email-template.js';
export class EmailDeliveryError extends ApiError {
  constructor(
    readonly retryable: boolean,
    retryAfter?: number,
  ) {
    super(
      503,
      'EMAIL_UNAVAILABLE',
      'Email delivery is temporarily unavailable.',
      retryAfter ? { retryAfter } : undefined,
    );
  }
}
/** Replace in tests through dependency injection; never expose inbox/debug routes. */
@Injectable()
export class DeliveryService {
  constructor(private readonly config: Configuration) {}
  requireEmail() {
    if (this.config.values.EMAIL_PROVIDER === 'disabled')
      throw new ApiError(503, 'EMAIL_UNAVAILABLE', 'Email delivery is not configured.');
  }
  requireSms() {
    if (this.config.values.SMS_PROVIDER === 'disabled')
      throw new ApiError(
        503,
        'SMS_UNAVAILABLE',
        'SMS delivery is not configured. Choose an authenticator app.',
      );
  }
  async email(to: string, purpose: EmailPurpose, token: string, origin?: string): Promise<void> {
    this.requireEmail();
    const template = emailTemplate(
      purpose.startsWith('admin-')
        ? publicSetupOrigin(origin ?? '')
        : this.config.values.FRONTEND_URL,
      purpose,
      token,
    );
    return this.sendEmail(to, template);
  }
  /** Explicit operator preflight only. Contains no credential, setup link, or account mutation. */
  deliveryCheck(to: string): Promise<void> {
    return this.sendEmail(to, {
      subject: 'Xelen Commerce administrator email delivery check',
      text: 'This is the approved administrator email delivery check. No account has been changed. Confirm receipt with your operator before the scheduled handover. No password or code is needed.',
      html: '<p>This is the approved Xelen Commerce administrator email delivery check.</p><p>No account has been changed. Confirm receipt with your operator before the scheduled handover. No password or code is needed.</p>',
    });
  }
  private async sendEmail(
    to: string,
    template: { subject: string; text: string; html: string },
  ): Promise<void> {
    this.requireEmail();
    const env = this.config.values;
    if (env.EMAIL_PROVIDER === 'brevo') {
      try {
        const response = await fetch('https://api.brevo.com/v3/smtp/email', {
          method: 'POST',
          redirect: 'error',
          signal: AbortSignal.timeout(10000),
          headers: {
            'api-key': env.BREVO_API_KEY,
            'content-type': 'application/json',
            accept: 'application/json',
          },
          body: JSON.stringify({
            sender: { email: env.EMAIL_FROM, name: env.EMAIL_FROM_NAME },
            to: [{ email: to }],
            subject: template.subject,
            htmlContent: template.html,
            textContent: template.text,
          }),
        });
        if (!response.ok) {
          const seconds = Number(
            response.headers.get('retry-after') ?? response.headers.get('x-sib-ratelimit-reset'),
          );
          await response.body?.cancel();
          throw new EmailDeliveryError(
            response.status === 429 || response.status >= 500,
            Number.isFinite(seconds) && seconds > 0
              ? Math.min(3600, Math.ceil(seconds))
              : undefined,
          );
        }
        await response.body?.cancel();
        return;
      } catch (error) {
        if (error instanceof EmailDeliveryError) throw error;
        throw new EmailDeliveryError(true);
      }
    }
    const transport = createTransport({
      host: env.SMTP_HOST,
      port: env.SMTP_PORT,
      secure: env.SMTP_SECURE,
      requireTLS: this.config.secureCookies && !env.SMTP_SECURE,
      connectionTimeout: 5000,
      socketTimeout: 10000,
      auth: env.SMTP_USER ? { user: env.SMTP_USER, pass: env.SMTP_PASSWORD } : undefined,
      logger: false,
      debug: false,
    });
    try {
      await transport.sendMail({
        from: env.EMAIL_FROM,
        to,
        subject: template.subject,
        text: template.text,
        html: template.html,
      });
    } catch {
      throw new ApiError(503, 'EMAIL_UNAVAILABLE', 'Email delivery is temporarily unavailable.');
    } finally {
      transport.close();
    }
  }
  async sms(to: string, code: string): Promise<void> {
    this.requireSms();
    const env = this.config.values;
    const body = new URLSearchParams({
      To: to,
      From: env.TWILIO_FROM,
      Body: `Xelen Commerce verification code: ${code}. Expires in 5 minutes. Do not share this code.`,
    });
    try {
      const response = await fetch(
        `https://api.twilio.com/2010-04-01/Accounts/${encodeURIComponent(env.TWILIO_ACCOUNT_SID)}/Messages.json`,
        {
          method: 'POST',
          headers: {
            Authorization: `Basic ${Buffer.from(`${env.TWILIO_ACCOUNT_SID}:${env.TWILIO_AUTH_TOKEN}`).toString('base64')}`,
            'Content-Type': 'application/x-www-form-urlencoded',
          },
          body,
          signal: AbortSignal.timeout(10000),
          redirect: 'error',
        },
      );
      if (!response.ok) throw new Error();
    } catch {
      throw new ApiError(503, 'SMS_UNAVAILABLE', 'SMS delivery is temporarily unavailable.');
    }
  }
}
