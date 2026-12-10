import { randomBytes } from 'node:crypto';
import { parseEnvironment } from '../../src/config/environment.js';
import { stagingAdminReviewUntil } from '../../src/modules/auth/staging-admin-review.js';

const email = 'reviewer@example.test';
const base = () => ({
  NODE_ENV: 'development',
  DATABASE_ENVIRONMENT: 'staging',
  DATABASE_URL:
    'postgresql://xelen_app:test@ep-restless-art-bb10fxsz-pooler.c-15.us-east-1.aws.neon.tech/neondb?sslmode=verify-full',
  JWT_ACCESS_SECRET: randomBytes(64).toString('hex'),
  JWT_REFRESH_SECRET: randomBytes(64).toString('hex'),
  TOKEN_HASH_SECRET: randomBytes(64).toString('hex'),
  MFA_ENCRYPTION_KEY: randomBytes(32).toString('base64'),
});
const configured = () =>
  parseEnvironment({
    ...base(),
    STAGING_ADMIN_REVIEW_EMAIL: email,
    STAGING_ADMIN_REVIEW_UNTIL: new Date(Date.now() + 3600000).toISOString(),
  });
const user = { email, roles: ['SUPER_ADMIN'] };

test('review access is disabled by default and only permits the exact database-verified platform identity', () => {
  expect(stagingAdminReviewUntil(parseEnvironment(base()), user)).toBeUndefined();
  const env = configured();
  expect(stagingAdminReviewUntil(env, user)?.toISOString()).toBe(env.STAGING_ADMIN_REVIEW_UNTIL);
  expect(stagingAdminReviewUntil(env, { ...user, email: 'other@example.test' })).toBeUndefined();
  expect(stagingAdminReviewUntil(env, { email, roles: ['MERCHANT_ADMIN'] })).toBeUndefined();
  expect(
    stagingAdminReviewUntil(env, user, Date.parse(env.STAGING_ADMIN_REVIEW_UNTIL)),
  ).toBeUndefined();
});
test('runtime policy rejects production, local databases, unrelated endpoints and wrong databases', () => {
  const env = configured();
  for (const patch of [
    { NODE_ENV: 'production' as const },
    { NODE_ENV: 'test' as const },
    { DATABASE_ENVIRONMENT: 'production' as const },
    { DATABASE_ENVIRONMENT: 'local' as const },
    { DATABASE_URL: env.DATABASE_URL.replace('restless-art-bb10fxsz', 'summer-sky-bbudhww5') },
    { DATABASE_URL: env.DATABASE_URL.replace('/neondb?', '/other?') },
  ])
    expect(stagingAdminReviewUntil({ ...env, ...patch }, user)).toBeUndefined();
});
test('configuration requires explicit email and fixed cutoff within 24 hours and refuses production', () => {
  const valid = {
    ...base(),
    STAGING_ADMIN_REVIEW_EMAIL: email,
    STAGING_ADMIN_REVIEW_UNTIL: new Date(Date.now() + 3600000).toISOString(),
  };
  for (const patch of [
    { STAGING_ADMIN_REVIEW_UNTIL: '' },
    { STAGING_ADMIN_REVIEW_EMAIL: '' },
    { STAGING_ADMIN_REVIEW_UNTIL: 'tomorrow' },
    { STAGING_ADMIN_REVIEW_EMAIL: '*' },
    { STAGING_ADMIN_REVIEW_UNTIL: new Date(Date.now() + 172800000).toISOString() },
    { NODE_ENV: 'production' },
    { DATABASE_ENVIRONMENT: 'production' },
  ])
    expect(() => parseEnvironment({ ...valid, ...patch })).toThrow();
  expect(() =>
    parseEnvironment({
      ...valid,
      STAGING_ADMIN_REVIEW_UNTIL: new Date(Date.now() - 1).toISOString(),
    }),
  ).not.toThrow();
});
