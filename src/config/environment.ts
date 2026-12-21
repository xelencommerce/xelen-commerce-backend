import { Injectable } from '@nestjs/common';
import { z } from 'zod';
const secret = z.string().min(64);
const boolean = z.enum(['true', 'false']).transform((value) => value === 'true');
const schema = z
  .object({
    COMMERCE_DATA_SOURCE: z.enum(['unavailable', 'figma-sample']).default('unavailable'),
    PAYMENTS_DATA_SOURCE: z.enum(['unavailable', 'figma-sample']).default('unavailable'),
    NODE_ENV: z.enum(['development', 'test', 'staging', 'production']).default('development'),
    HOST: z.enum(['127.0.0.1', '0.0.0.0']).default('127.0.0.1'),
    PORT: z.coerce.number().int().min(1).max(65535).default(4000),
    API_PREFIX: z.literal('api/v1').default('api/v1'),
    DATABASE_ENVIRONMENT: z.enum(['local', 'staging', 'production']).default('local'),
    DATABASE_URL: z
      .string()
      .url()
      .refine((value) => /^postgres(?:ql)?:\/\//.test(value)),
    DB_POOL_MAX: z.coerce.number().int().min(1).max(50).default(10),
    DB_CONNECT_TIMEOUT_MS: z.coerce.number().int().min(1000).max(60000).default(10000),
    REDIS_URL: z.preprocess(
      (value) => (value === '' ? undefined : value),
      z.string().url().optional(),
    ),
    JWT_ACCESS_SECRET: secret,
    JWT_REFRESH_SECRET: secret,
    TOKEN_HASH_SECRET: secret,
    JWT_ACCESS_TTL: z.coerce.number().int().min(60).max(900).default(900),
    JWT_REFRESH_TTL: z.coerce.number().int().min(3600).max(604800).default(604800),
    JWT_REMEMBER_TTL: z.coerce.number().int().min(3600).max(2592000).default(2592000),
    JWT_ISSUER: z.string().min(1).default('xelen-commerce'),
    JWT_AUDIENCE: z.string().min(1).default('xelen-api'),
    MFA_ENCRYPTION_KEY: z
      .string()
      .refine(
        (value) => /^[A-Za-z0-9+/]{43}=$/.test(value) && Buffer.from(value, 'base64').length === 32,
        'Use a base64-encoded 32-byte key.',
      ),
    FRONTEND_URL: z.string().url().default('http://localhost:5173'),
    CORS_ORIGINS: z.string().min(1).default('http://localhost:5173'),
    COOKIE_SAME_SITE: z.enum(['strict', 'lax', 'none']).default('lax'),
    TRUST_PROXY_HOPS: z.coerce.number().int().min(0).max(2).default(0),
    DOCS_ENABLED: boolean.default(true),
    EMAIL_PROVIDER: z.enum(['disabled', 'smtp', 'brevo']).default('disabled'),
    EMAIL_FROM: z.email().default('security@localhost.test'),
    EMAIL_FROM_NAME: z.string().trim().min(1).max(100).default('Xelen Commerce'),
    BREVO_API_KEY: z.string().default(''),
    AUTH_PROXY_SECRET: z.string().default(''),
    SMTP_HOST: z.string().default('127.0.0.1'),
    SMTP_PORT: z.coerce.number().int().min(1).max(65535).default(51025),
    SMTP_USER: z.string().default(''),
    SMTP_PASSWORD: z.string().default(''),
    SMTP_SECURE: boolean.default(false),
    SMS_PROVIDER: z.enum(['disabled', 'twilio']).default('disabled'),
    TWILIO_ACCOUNT_SID: z.string().default(''),
    TWILIO_AUTH_TOKEN: z.string().default(''),
    TWILIO_FROM: z.string().default(''),
  })
  .superRefine((env, context) => {
    if (
      env.PAYMENTS_DATA_SOURCE === 'figma-sample' &&
      (env.NODE_ENV === 'production' || env.DATABASE_ENVIRONMENT === 'production')
    )
      context.addIssue({
        code: 'custom',
        path: ['PAYMENTS_DATA_SOURCE'],
        message: 'Figma samples are allowed only in development, testing or staging.',
      });
    if (
      env.COMMERCE_DATA_SOURCE === 'figma-sample' &&
      (env.NODE_ENV === 'production' || env.DATABASE_ENVIRONMENT === 'production')
    )
      context.addIssue({
        code: 'custom',
        path: ['COMMERCE_DATA_SOURCE'],
        message: 'Commerce Figma samples are permitted only in nonproduction environments.',
      });
    const production = env.NODE_ENV === 'production' || env.NODE_ENV === 'staging';
    if (env.EMAIL_PROVIDER === 'brevo' && !env.BREVO_API_KEY.trim())
      context.addIssue({
        code: 'custom',
        path: ['BREVO_API_KEY'],
        message: 'Configure a backend-only Brevo API key.',
      });
    if (env.AUTH_PROXY_SECRET && env.AUTH_PROXY_SECRET.length < 64)
      context.addIssue({
        code: 'custom',
        path: ['AUTH_PROXY_SECRET'],
        message: 'Use a proxy secret of at least 64 characters.',
      });
    if (new Set([env.JWT_ACCESS_SECRET, env.JWT_REFRESH_SECRET, env.TOKEN_HASH_SECRET]).size !== 3)
      context.addIssue({
        code: 'custom',
        path: ['JWT_ACCESS_SECRET'],
        message: 'Use distinct secrets.',
      });
    for (const origin of env.CORS_ORIGINS.split(',').map((value) => value.trim())) {
      try {
        const url = new URL(origin);
        if (
          url.origin !== origin ||
          !['http:', 'https:'].includes(url.protocol) ||
          (production && url.protocol !== 'https:')
        )
          throw new Error();
      } catch {
        context.addIssue({
          code: 'custom',
          path: ['CORS_ORIGINS'],
          message: 'Use exact HTTP(S) origins; HTTPS is required outside local development.',
        });
      }
    }
    try {
      const url = new URL(env.FRONTEND_URL);
      if (url.origin !== env.FRONTEND_URL || !['http:', 'https:'].includes(url.protocol))
        throw new Error();
    } catch {
      context.addIssue({
        code: 'custom',
        path: ['FRONTEND_URL'],
        message: 'Use an exact frontend HTTP(S) origin without a path.',
      });
    }
    // URL validation already reports the field; do not throw an unredacted Node URL error.
    if (!URL.canParse(env.DATABASE_URL)) return;
    const database = new URL(env.DATABASE_URL);
    if (
      env.DATABASE_ENVIRONMENT === 'local' &&
      !['localhost', '127.0.0.1', '[::1]', 'postgres'].includes(database.hostname)
    )
      context.addIssue({
        code: 'custom',
        path: ['DATABASE_ENVIRONMENT'],
        message: 'Cloud databases require an explicit staging or production database environment.',
      });
    if (
      env.DATABASE_ENVIRONMENT !== 'local' &&
      ['localhost', '127.0.0.1', '[::1]', 'postgres'].includes(database.hostname)
    )
      context.addIssue({
        code: 'custom',
        path: ['DATABASE_ENVIRONMENT'],
        message: 'Cloud profiles cannot target the local development or test database.',
      });
    if (
      (production || env.DATABASE_ENVIRONMENT !== 'local') &&
      database.searchParams.get('sslmode') !== 'verify-full'
    )
      context.addIssue({
        code: 'custom',
        path: ['DATABASE_URL'],
        message: 'Staging/production require sslmode=verify-full with a trusted database CA.',
      });
    if (production && env.DOCS_ENABLED)
      context.addIssue({
        code: 'custom',
        path: ['DOCS_ENABLED'],
        message: 'Staging/production require disabled public Swagger.',
      });
    if (production && env.EMAIL_PROVIDER === 'disabled')
      context.addIssue({
        code: 'custom',
        path: ['EMAIL_PROVIDER'],
        message: 'Staging/production require a configured email provider.',
      });
    if (production && !env.FRONTEND_URL.startsWith('https://'))
      context.addIssue({
        code: 'custom',
        path: ['FRONTEND_URL'],
        message: 'Staging/production require an HTTPS frontend origin.',
      });
    if (env.COOKIE_SAME_SITE === 'none' && !production)
      context.addIssue({
        code: 'custom',
        path: ['COOKIE_SAME_SITE'],
        message: 'SameSite=None requires secure deployment.',
      });
    if (
      env.SMS_PROVIDER === 'twilio' &&
      (!env.TWILIO_ACCOUNT_SID || !env.TWILIO_AUTH_TOKEN || !env.TWILIO_FROM)
    )
      context.addIssue({
        code: 'custom',
        path: ['SMS_PROVIDER'],
        message: 'Configure all Twilio credentials before enabling SMS.',
      });
  });
export type Environment = z.infer<typeof schema>;
export class EnvironmentValidationError extends Error {
  constructor(
    message: string,
    readonly fields: string[],
  ) {
    super(message);
    this.name = 'EnvironmentValidationError';
  }
}
export function parseEnvironment(input: Record<string, unknown>): Environment {
  const parsed = schema.safeParse(input);
  if (!parsed.success)
    throw new EnvironmentValidationError(
      `Invalid environment: ${parsed.error.issues.map((issue) => `${issue.path.join('.')}: ${issue.message}`).join('; ')}`,
      [...new Set(parsed.error.issues.map((issue) => String(issue.path[0] ?? 'NODE_ENV')))],
    );
  return parsed.data;
}
@Injectable()
export class Configuration {
  readonly values = parseEnvironment(process.env);
  get secureCookies(): boolean {
    return ['production', 'staging'].includes(this.values.NODE_ENV);
  }
  get corsOrigins(): string[] {
    return this.values.CORS_ORIGINS.split(',').map((value) => value.trim());
  }
  get refreshCookie(): string {
    return this.secureCookies ? '__Host-xelen_refresh' : 'xelen_refresh';
  }
  get csrfCookie(): string {
    return this.secureCookies ? '__Host-xelen_csrf' : 'xelen_csrf';
  }
  get registrationCookie(): string {
    return this.secureCookies ? '__Host-xelen_registration' : 'xelen_registration';
  }
}
