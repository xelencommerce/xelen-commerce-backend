import 'reflect-metadata';
import 'dotenv/config';
import { randomBytes, randomUUID } from 'node:crypto';
import { isDeepStrictEqual } from 'node:util';
import { Test } from '@nestjs/testing';
import type { INestApplication } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import request, { type Response as TestResponse } from 'supertest';
import pg from 'pg';
import * as OTPAuth from 'otpauth';
import { Configuration } from '../../src/config/environment.js';
import { AppModule } from '../../src/app.module.js';
import { configureApplication } from '../../src/bootstrap.js';
import { DatabaseService } from '../../src/infrastructure/database/database.service.js';
import { CryptoService } from '../../src/infrastructure/security/crypto.service.js';
import { EmailOutboxService } from '../../src/infrastructure/email/email-outbox.service.js';
import { DeliveryService } from '../../src/infrastructure/email/delivery.service.js';
import { PasswordService } from '../../src/modules/auth/password.service.js';
import { RateLimiter } from '../../src/infrastructure/database/rate-limiter.service.js';
import { seedStagingFixtures, stagingFixtures } from '../../scripts/staging-fixtures.js';
import {
  handoverAdmins,
  provisionAdmin,
  resendAdminSetup,
} from '../../scripts/admin-setup-operator.js';
import { convertMerchantToSuperAdmin } from '../../scripts/convert-admin-account.js';

class TestDelivery {
  failEmail = false;
  emails: { to: string; purpose: string; token: string }[] = [];
  messages: { to: string; code: string }[] = [];
  requireEmail() {}
  requireSms() {}
  async email(to: string, purpose: string, token: string) {
    if (this.failEmail) throw new Error('Simulated provider failure');
    this.emails.push({ to, purpose, token });
  }
  async sms(to: string, code: string) {
    this.messages.push({ to, code });
  }
  token(email: string, purpose: string) {
    const match = [...this.emails]
      .reverse()
      .find((item) => item.to === email && item.purpose === purpose);
    if (!match) throw new Error('Missing test delivery');
    return match.token;
  }
}
interface Identity {
  email: string;
  id: string;
  tenantId: string;
  challengeToken: string;
  access: string;
  cookies: string[];
  csrf: string;
  recoveryCodes: string[];
  totp?: OTPAuth.TOTP;
}
interface Flow {
  challengeToken: string;
  availableMethods: string[];
  status: string;
}
const password = 'Test-only-password1!';
const prefix = '/api/v1';
const origin = 'http://localhost:5173';
const cookiesFrom = (response: TestResponse): string[] => {
  const cookies = response.headers['set-cookie'] as unknown as string[] | undefined;
  return (cookies ?? []).map((cookie) => cookie.split(';')[0]!);
};
const issued = (response: TestResponse) => ({
  access: response.body.data.accessToken as string,
  csrf: response.body.data.csrfToken as string,
  cookies: cookiesFrom(response),
  recoveryCodes: (response.body.data.recoveryCodes ?? []) as string[],
});

describe('PostgreSQL-backed security and API integration', () => {
  let app: INestApplication;
  let db: DatabaseService;
  let admin: pg.Client;
  let crypto: CryptoService;
  const delivery = new TestDelivery();
  let merchantA: Identity;
  let merchantB: Identity;
  let superAdmin: Identity;
  let superAdminRecoveryAccess: string;
  const post = (path: string) => request(app.getHttpServer()).post(`${prefix}${path}`);
  const get = (path: string, user?: Identity) => {
    const query = request(app.getHttpServer()).get(`${prefix}${path}`);
    return user ? query.auth(user.access, { type: 'bearer' }) : query;
  };
  async function deliverAll() {
    for (let i = 0; i < 30 && (await db.emailOutbox.count()); i++)
      await app.get(EmailOutboxService).dispatchOne();
  }
  function continuationRequest(path: string, registered: TestResponse) {
    const cookies = cookiesFrom(registered);
    const csrf = cookies
      .find((cookie) => cookie.startsWith('xelen_csrf='))
      ?.slice('xelen_csrf='.length);
    return post(path)
      .set('Cookie', cookies)
      .set('Origin', origin)
      .set('X-CSRF-Token', decodeURIComponent(csrf ?? ''));
  }
  async function claim(registered: TestResponse) {
    return continuationRequest(
      `/auth/registration/${registered.body.data.registrationFlowId}/claim`,
      registered,
    )
      .send({})
      .expect(200);
  }
  async function pending(): Promise<Identity> {
    const email = `test-${randomUUID()}@example.test`;
    const response = await post('/auth/register')
      .send({ email: ` ${email.toUpperCase()} `, password, confirmPassword: password })
      .expect(202);
    expect(response.body.data.status).toBe('REQUEST_ACCEPTED');
    expect(response.body.data.accessToken).toBeUndefined();
    const stored = await db.user.findUniqueOrThrow({ where: { email } });
    const membership = await admin.query(
      'SELECT "tenantId" FROM "MerchantMembership" WHERE "userId"=$1',
      [stored.id],
    );
    await deliverAll();
    const token = delivery.token(email, 'verify-email');
    const verified = await post('/auth/verify-email').send({ token }).expect(200);
    expect(verified.body.data).toEqual({ status: 'EMAIL_VERIFIED' });
    expect(verified.headers['set-cookie']).toBeUndefined();
    const flow = await claim(response);
    expect(flow.body.data.status).toBe('MFA_ENROLLMENT_REQUIRED');
    return {
      email,
      id: stored.id,
      tenantId: membership.rows[0].tenantId,
      challengeToken: flow.body.data.challengeToken,
      access: '',
      csrf: '',
      cookies: [],
      recoveryCodes: [],
    };
  }
  async function registerTotp(): Promise<Identity> {
    const identity = await pending();
    const setup = await post('/auth/mfa/totp/setup')
      .send({ challengeToken: identity.challengeToken })
      .expect(200);
    identity.totp = OTPAuth.URI.parse(setup.body.data.otpauthUri) as OTPAuth.TOTP;
    const confirmed = await post('/auth/mfa/totp/confirm')
      .send({ challengeToken: identity.challengeToken, code: identity.totp.generate() })
      .expect(200);
    Object.assign(identity, issued(confirmed));
    return identity;
  }
  async function loginFlow(user: Identity): Promise<Flow> {
    return (
      await post('/auth/login').send({ email: user.email, password, remember: true }).expect(200)
    ).body.data;
  }
  async function allowNewTotp(user: Identity) {
    await admin.query('UPDATE "MfaMethod" SET "lastCounter"=NULL WHERE "userId"=$1 AND kind=$2', [
      user.id,
      'TOTP',
    ]);
  }
  async function loginTotp(user: Identity) {
    await allowNewTotp(user);
    const flow = await loginFlow(user);
    expect(flow.status).toBe('MFA_REQUIRED');
    await post('/auth/mfa/challenge')
      .send({ challengeToken: flow.challengeToken, method: 'TOTP' })
      .expect(200);
    const verified = await post('/auth/mfa/verify')
      .send({ challengeToken: flow.challengeToken, code: user.totp!.generate() })
      .expect(200);
    Object.assign(user, issued(verified));
    return user;
  }
  async function reauth(user: Identity): Promise<string> {
    await allowNewTotp(user);
    const flow = await post('/auth/reauthenticate')
      .auth(user.access, { type: 'bearer' })
      .send({ password })
      .expect(200);
    await post('/auth/mfa/challenge')
      .send({ challengeToken: flow.body.data.challengeToken, method: 'TOTP' })
      .expect(200);
    const verified = await post('/auth/mfa/verify')
      .send({ challengeToken: flow.body.data.challengeToken, code: user.totp!.generate() })
      .expect(200);
    expect(verified.body.data.status).toBe('REAUTHENTICATED');
    expect(verified.body.data.accessToken).toBeUndefined();
    return verified.body.data.reauthToken;
  }
  beforeAll(async () => {
    const runtime = process.env.TEST_DATABASE_URL;
    const migration = process.env.TEST_MIGRATION_DATABASE_URL;
    if (!runtime || !migration)
      throw new Error(
        'Set isolated TEST_DATABASE_URL and TEST_MIGRATION_DATABASE_URL; integration tests are never silently skipped.',
      );
    for (const value of [runtime, migration]) {
      const url = new URL(value);
      if (
        !['127.0.0.1', 'localhost', 'postgres'].includes(url.hostname) ||
        url.pathname !== '/xelen_test'
      )
        throw new Error('Tests only permit the isolated local xelen_test database.');
    }
    process.env.NODE_ENV = 'test';
    process.env.PAYMENTS_DATA_SOURCE = 'figma-sample';
    process.env.COMMERCE_DATA_SOURCE = 'figma-sample';
    process.env.DATABASE_URL = runtime;
    process.env.REDIS_URL = '';
    // Delivery is driven explicitly below; do not start the real provider's background timer.
    process.env.EMAIL_PROVIDER = 'disabled';
    process.env.CORS_ORIGINS = origin;
    process.env.DOCS_ENABLED = 'true';
    admin = new pg.Client({ connectionString: migration });
    await admin.connect();
    await admin.query('TRUNCATE "User", "Merchant", "RateLimitBucket" CASCADE');
    const module = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(DeliveryService)
      .useValue(delivery)
      .compile();
    app = module.createNestApplication({ bodyParser: false, logger: false });
    configureApplication(app);
    await app.init();
    db = app.get(DatabaseService);
    crypto = app.get(CryptoService);
  });
  beforeEach(async () => {
    if (db) await db.rateLimitBucket.deleteMany();
  });
  afterAll(async () => {
    await app?.close();
    await admin?.end();
  });

  test('readiness, OpenAPI, request IDs, validation, payload limits, JSON and safe errors', async () => {
    const timezone = await db.$queryRaw<
      { zone: string }[]
    >`SELECT current_setting('TimeZone') AS zone`;
    expect(timezone[0]?.zone).toBe('UTC');
    const instant = new Date('2026-12-02T00:30:00Z');
    const bound = await db.$queryRaw<
      { utc: string }[]
    >`SELECT to_char(${instant}::timestamptz AT TIME ZONE 'UTC','YYYY-MM-DD HH24:MI') AS utc`;
    expect(bound[0]?.utc).toBe('2026-12-02 00:30');
    expect((await get('/health/ready').expect(200)).body.data).toEqual({
      status: 'ready',
      database: 'ready',
      redis: 'disabled',
    });
    const health = await get('/health/live').set('X-Request-Id', 'test-correlation').expect(200);
    expect(health.headers['x-request-id']).toBe('test-correlation');
    const docs = await request(app.getHttpServer()).get('/api/docs-json').expect(200);
    expect(docs.body.paths[`${prefix}/auth/login`]).toBeDefined();
    expect(Object.keys(docs.body.paths).length).toBeGreaterThan(20);
    const invalid = await post('/auth/register')
      .send({
        email: 'invalid',
        password: 'bad',
        confirmPassword: 'different',
        role: 'SUPER_ADMIN',
      })
      .expect(400);
    expect(invalid.body.error.code).toBe('VALIDATION_ERROR');
    expect(invalid.body.error).not.toHaveProperty('stack');
    const large = await post('/auth/login')
      .send({ email: 'user@example.test', password: 'x'.repeat(70000) })
      .expect(413);
    expect(large.body.error.code).toBe('PAYLOAD_TOO_LARGE');
    expect(large.headers['x-request-id']).toBeTruthy();
    await post('/auth/login').set('Content-Type', 'text/plain').send('bad').expect(415);
    const blocked = await post('/auth/login')
      .set('Origin', 'https://evil.example')
      .send({})
      .expect(403);
    expect(blocked.body.requestId).toBeTruthy();
    const unknown = await get('/unknown').expect(404);
    expect(unknown.body.error.code).toBe('NOT_FOUND');
  });
  test('registration is transactional, normalizes email, hashes passwords and requires email ownership', async () => {
    const email = `ownership-${randomUUID()}@example.test`;
    await post('/auth/register')
      .send({ email, password, confirmPassword: password, roles: ['SUPER_ADMIN'] })
      .expect(400);
    expect(await db.user.findUnique({ where: { email } })).toBeNull();
    const registered = await post('/auth/register')
      .send({ email: ` ${email.toUpperCase()} `, password, confirmPassword: password })
      .expect(202);
    const user = await db.user.findUniqueOrThrow({ where: { email } });
    expect(user.passwordHash).toMatch(/^\$argon2id/);
    expect(user.emailVerifiedAt).toBeNull();
    expect(await db.userRole.count({ where: { userId: user.id } })).toBe(0);
    expect(
      (
        await post('/auth/register')
          .send({ email, password, confirmPassword: password })
          .expect(202)
      ).body.data,
    ).toMatchObject({
      status: registered.body.data.status,
      message: registered.body.data.message,
      resendAfter: 45,
      registrationFlowId: expect.any(String),
      expiresIn: expect.any(Number),
    });
    const rejected = await post('/auth/login').send({ email, password }).expect(401);
    expect(
      (await post('/auth/login').send({ email: 'absent@example.test', password }).expect(401)).body
        .error,
    ).toEqual(rejected.body.error);
    await deliverAll();
    const token = delivery.token(email, 'verify-email');
    expect(
      (await db.userToken.findFirstOrThrow({ where: { userId: user.id } })).tokenHash,
    ).not.toBe(token);
    const verified = await post('/auth/verify-email').send({ token }).expect(200);
    expect(verified.body.data).toEqual({ status: 'EMAIL_VERIFIED' });
    const flow = await claim(registered);
    await post('/auth/verify-email').send({ token }).expect(401);
    await post('/auth/mfa/verify')
      .send({ challengeToken: flow.body.data.challengeToken, code: '123456' })
      .expect(401);
  });
  test('TOTP enrollment returns real QR, encrypted secrets and one-time recovery codes; challenge cannot replay', async () => {
    merchantA = await registerTotp();
    merchantB = await registerTotp();
    const method = await db.mfaMethod.findUniqueOrThrow({
      where: { userId_kind: { userId: merchantA.id, kind: 'TOTP' } },
    });
    expect(method.secretCipher).not.toContain(merchantA.totp!.secret.base32);
    expect(crypto.decrypt(method.secretCipher!)).toBe(merchantA.totp!.secret.base32);
    expect(merchantA.recoveryCodes).toHaveLength(10);
    expect(await db.recoveryCode.count({ where: { userId: merchantA.id } })).toBe(10);
    const recovery = await db.recoveryCode.findFirstOrThrow({ where: { userId: merchantA.id } });
    expect(merchantA.recoveryCodes).not.toContain(recovery.codeHash);
    await post('/auth/mfa/totp/confirm')
      .send({ challengeToken: merchantA.challengeToken, code: merchantA.totp!.generate() })
      .expect(401);
    const me = await get('/auth/me', merchantA).expect(200);
    expect(me.body.data.memberships[0].tenantId).toBe(merchantA.tenantId);
    expect(me.body.data.roles).toEqual([]);
    expect(me.body.data.dashboard).toBe('/merchant');
    const cookie = merchantA.cookies.find((value) => value.startsWith('xelen_refresh='));
    expect(cookie).toBeTruthy();
  });
  test('tenant access is enforced by guards, repository and forced RLS; no context leaks from pooled transactions', async () => {
    await request(app.getHttpServer())
      .patch(`${prefix}/merchants/${merchantA.tenantId}/business-profile`)
      .auth(merchantA.access, { type: 'bearer' })
      .send({ businessName: 'Merchant A', industry: 'Other', otherIndustry: 'Specialty shop' })
      .expect(200);
    await request(app.getHttpServer())
      .patch(`${prefix}/merchants/${merchantB.tenantId}/business-profile`)
      .auth(merchantB.access, { type: 'bearer' })
      .send({ businessName: 'Merchant B', industry: 'Other', otherIndustry: 'Independent shop' })
      .expect(200);
    await get(`/merchants/${merchantA.tenantId}/business-profile`, merchantA).expect(200);
    await get(`/merchants/${merchantB.tenantId}/business-profile`, merchantA).expect(404);
    await request(app.getHttpServer())
      .patch(`${prefix}/merchants/${merchantB.tenantId}/business-profile`)
      .auth(merchantA.access, { type: 'bearer' })
      .send({ businessName: 'Intruder', industry: 'Other', otherIndustry: 'invalid' })
      .expect(404);
    await admin.query('UPDATE "Merchant" SET status=$1 WHERE id=$2', [
      'SUSPENDED',
      merchantA.tenantId,
    ]);
    await get(`/merchants/${merchantA.tenantId}/business-profile`, merchantA).expect(404);
    await admin.query('UPDATE "Merchant" SET status=$1 WHERE id=$2', [
      'PENDING',
      merchantA.tenantId,
    ]);
    expect(await db.businessProfile.findMany()).toEqual([]);
    expect(
      await db.tenant(merchantA.id, merchantA.tenantId, (tx) =>
        tx.businessProfile.findFirst({ where: { tenantId: merchantB.tenantId } }),
      ),
    ).toBeNull();
    await expect(
      db.tenant(merchantA.id, merchantA.tenantId, (tx) =>
        tx.businessProfile.updateMany({
          where: { tenantId: merchantA.tenantId },
          data: { tenantId: merchantB.tenantId },
        }),
      ),
    ).rejects.toThrow();
    expect(await db.merchant.findMany()).toEqual([]);
    await expect(db.$executeRaw`UPDATE "AuditLog" SET action='FORGED'`).rejects.toThrow();
    await expect(
      db.userRole.create({
        data: { userId: merchantA.id, roleId: '00000000-0000-4000-8000-000000000001' },
      }),
    ).rejects.toThrow();
    const rls = await admin.query(
      "SELECT relname, relrowsecurity, relforcerowsecurity FROM pg_class WHERE relname IN ('Merchant','BusinessProfile','MerchantMembership','AuditLog')",
    );
    expect(rls.rows.every((row) => row.relrowsecurity && row.relforcerowsecurity)).toBe(true);
    await admin.query('UPDATE "MerchantMembership" SET status=$1 WHERE "userId"=$2', [
      'REVOKED',
      merchantA.id,
    ]);
    await get(`/merchants/${merchantA.tenantId}/business-profile`, merchantA).expect(404);
    await admin.query('UPDATE "MerchantMembership" SET status=$1 WHERE "userId"=$2', [
      'ACTIVE',
      merchantA.id,
    ]);
  });
  test('deny-by-default authorization, strict JWT validation and no session before MFA', async () => {
    await get('/auth/me').expect(401);
    await get('/super-admin/dashboard/metrics', merchantA).expect(403);
    const flow = await loginFlow(merchantA);
    expect(flow).not.toHaveProperty('accessToken');
    await post('/auth/mfa/challenge')
      .send({ challengeToken: flow.challengeToken, method: 'TOTP' })
      .expect(200);
    // Pin a consumed counter explicitly; enrollment may have crossed a 30-second boundary.
    const consumedAt = Date.now();
    const consumedCode = merchantA.totp!.generate({ timestamp: consumedAt });
    await admin.query('UPDATE "MfaMethod" SET "lastCounter"=$1 WHERE "userId"=$2 AND kind=$3', [
      Math.floor(consumedAt / 30000),
      merchantA.id,
      'TOTP',
    ]);
    await post('/auth/mfa/verify')
      .send({ challengeToken: flow.challengeToken, code: consumedCode })
      .expect(401);
    await allowNewTotp(merchantA);
    const valid = await post('/auth/mfa/verify')
      .send({ challengeToken: flow.challengeToken, code: merchantA.totp!.generate() })
      .expect(200);
    Object.assign(merchantA, issued(valid));
    const jwt = new JwtService();
    const claims = jwt.decode(merchantA.access) as Record<string, unknown>;
    delete claims.iat;
    delete claims.exp;
    delete claims.aud;
    delete claims.iss;
    for (const options of [
      { expiresIn: -1 },
      { audience: 'wrong-audience' },
      { issuer: 'wrong-issuer' },
      { algorithm: 'HS256' },
    ]) {
      const token = jwt.sign(claims, {
        secret: process.env.JWT_ACCESS_SECRET!,
        algorithm: 'HS512',
        issuer: 'xelen-commerce',
        audience: 'xelen-api',
        expiresIn: 300,
        ...options,
        header: { typ: 'at+jwt', alg: options.algorithm ?? 'HS512' },
      } as Parameters<JwtService['sign']>[1]);
      await request(app.getHttpServer())
        .get(`${prefix}/auth/me`)
        .auth(token, { type: 'bearer' })
        .expect(401);
    }
  });
  test('HttpOnly refresh rotates, CSRF is enforced, reuse revokes the entire session', async () => {
    await loginTotp(merchantA);
    const old = { ...merchantA, cookies: [...merchantA.cookies] };
    await post('/auth/refresh').set('Cookie', old.cookies).send({}).expect(403);
    await post('/auth/refresh')
      .set('Cookie', old.cookies)
      .set('Origin', origin)
      .set('X-CSRF-Token', 'forged')
      .send({})
      .expect(403);
    const next = await post('/auth/refresh')
      .set('Cookie', old.cookies)
      .set('Origin', origin)
      .set('X-CSRF-Token', old.csrf)
      .send({})
      .expect(200);
    const setCookies = next.headers['set-cookie'] as unknown as string[];
    expect(setCookies.find((value) => value.startsWith('xelen_refresh='))).toContain('HttpOnly');
    expect(next.body.data).not.toHaveProperty('refreshToken');
    expect(cookiesFrom(next)).not.toEqual(old.cookies);
    const renewed = { ...merchantA, ...issued(next) };
    await get('/auth/me', renewed).expect(200);
    await post('/auth/refresh')
      .set('Cookie', old.cookies)
      .set('Origin', origin)
      .set('X-CSRF-Token', old.csrf)
      .send({})
      .expect(401);
    await get('/auth/me', renewed).expect(401);
    expect(await db.auditLog.count()).toBe(0); // audit RLS requires explicit context
    const audit = await admin.query(
      'SELECT action FROM "AuditLog" WHERE "actorId"=$1 AND action=$2',
      [merchantA.id, 'REFRESH_REUSE_DETECTED'],
    );
    expect(audit.rowCount).toBe(1);
    await loginTotp(merchantA);
  });
  test('SMS enrollment validates E.164, hashes codes, enforces cooldown, expiry and single-use', async () => {
    const sms = await pending();
    await post('/auth/mfa/challenge')
      .send({ challengeToken: sms.challengeToken, method: 'SMS', phone: '+1000' })
      .expect(400);
    const sent = await post('/auth/mfa/challenge')
      .send({ challengeToken: sms.challengeToken, method: 'SMS', phone: '+14155552671' })
      .expect(200);
    expect(sent.body.data.maskedDestination).toBe('••••2671');
    const firstCode = delivery.messages.at(-1)!.code;
    const challenge = await db.mfaChallenge.findUniqueOrThrow({
      where: { tokenHash: crypto.digest('challenge', sms.challengeToken) },
    });
    expect(challenge.otpHash).not.toBe(firstCode);
    expect(challenge.otpHash).not.toContain(firstCode);
    await post('/auth/mfa/resend').send({ challengeToken: sms.challengeToken }).expect(429);
    await db.mfaChallenge.update({
      where: { id: challenge.id },
      data: { lastSentAt: new Date(Date.now() - 46000) },
    });
    await post('/auth/mfa/resend').send({ challengeToken: sms.challengeToken }).expect(200);
    const code = delivery.messages.at(-1)!.code;
    await db.mfaChallenge.update({
      where: { id: challenge.id },
      data: { otpExpiresAt: new Date(Date.now() - 1000) },
    });
    await post('/auth/mfa/verify').send({ challengeToken: sms.challengeToken, code }).expect(401);
    await db.mfaChallenge.update({
      where: { id: challenge.id },
      data: { otpExpiresAt: new Date(Date.now() + 60000) },
    });
    const verified = await post('/auth/mfa/verify')
      .send({ challengeToken: sms.challengeToken, code })
      .expect(200);
    expect(verified.body.data.accessToken).toBeTruthy();
    await post('/auth/mfa/verify').send({ challengeToken: sms.challengeToken, code }).expect(401);
    const flow = await loginFlow(sms);
    await post('/auth/mfa/challenge')
      .send({ challengeToken: flow.challengeToken, method: 'SMS', phone: '+442079460123' })
      .expect(400);
    await post('/auth/mfa/challenge')
      .send({ challengeToken: flow.challengeToken, method: 'SMS' })
      .expect(200);
    for (let count = 0; count < 5; count++)
      await post('/auth/mfa/verify')
        .send({ challengeToken: flow.challengeToken, code: '00000x' })
        .expect(401);
    await post('/auth/mfa/verify')
      .send({ challengeToken: flow.challengeToken, code: delivery.messages.at(-1)!.code })
      .expect(401);
  });
  test('password reset is generic, expiring, hashed, single-use and revokes every session', async () => {
    const actual = await post('/auth/forgot-password').send({ email: merchantB.email }).expect(202);
    expect(
      (await post('/auth/forgot-password').send({ email: 'absent@example.test' }).expect(202)).body
        .data,
    ).toEqual(actual.body.data);
    await deliverAll();
    const token = delivery.token(merchantB.email, 'reset-password');
    const stored = await db.userToken.findUniqueOrThrow({
      where: { tokenHash: crypto.digest('password-reset', token) },
    });
    expect(stored.tokenHash).not.toBe(token);
    const newPassword = 'Changed-password2!';
    await post('/auth/reset-password')
      .send({ token, password: 'weak', confirmPassword: 'weak' })
      .expect(400);
    await db.userToken.update({
      where: { id: stored.id },
      data: { expiresAt: new Date(Date.now() - 1000) },
    });
    await post('/auth/reset-password')
      .send({ token, password: newPassword, confirmPassword: newPassword })
      .expect(401);
    await db.userToken.update({
      where: { id: stored.id },
      data: { expiresAt: new Date(Date.now() + 60000) },
    });
    await post('/auth/reset-password')
      .send({ token, password: newPassword, confirmPassword: newPassword })
      .expect(200);
    await post('/auth/reset-password')
      .send({ token, password: newPassword, confirmPassword: newPassword })
      .expect(401);
    await get('/auth/me', merchantB).expect(401);
    await post('/auth/login').send({ email: merchantB.email, password }).expect(401);
    const user = await db.user.findUniqueOrThrow({ where: { id: merchantB.id } });
    expect(await app.get(PasswordService).verify(user.passwordHash, newPassword)).toBe(true);
  });
  test('recovery codes are single-use; sensitive MFA enrollment requires fresh password and factor', async () => {
    const code = merchantA.recoveryCodes[0]; // a later login response does not return recovery codes
    const storedCodes = await db.recoveryCode.count({
      where: { userId: merchantA.id, usedAt: null },
    });
    expect(storedCodes).toBe(10);
    expect(code).toBeUndefined(); // no secret recovery codes re-disclosed during login
    const grant = await reauth(merchantA);
    const generated = await post('/auth/mfa/recovery-codes')
      .auth(merchantA.access, { type: 'bearer' })
      .send({ reauthToken: grant })
      .expect(200);
    const recoveryCode = generated.body.data.recoveryCodes[0] as string;
    await post('/auth/mfa/recovery-codes')
      .auth(merchantA.access, { type: 'bearer' })
      .send({ reauthToken: grant })
      .expect(403);
    const flow = await loginFlow(merchantA);
    await post('/auth/mfa/challenge')
      .send({ challengeToken: flow.challengeToken, method: 'RECOVERY' })
      .expect(200);
    const result = await post('/auth/mfa/verify')
      .send({ challengeToken: flow.challengeToken, code: recoveryCode })
      .expect(200);
    Object.assign(merchantA, issued(result));
    const replay = await loginFlow(merchantA);
    await post('/auth/mfa/challenge')
      .send({ challengeToken: replay.challengeToken, method: 'RECOVERY' })
      .expect(200);
    await post('/auth/mfa/verify')
      .send({ challengeToken: replay.challengeToken, code: recoveryCode })
      .expect(401);
    await post('/auth/mfa/enrollment')
      .auth(merchantA.access, { type: 'bearer' })
      .send({ reauthToken: randomBytes(32).toString('base64url') })
      .expect(403);
    const renewed = await reauth(merchantA);
    const enrollment = await post('/auth/mfa/enrollment')
      .auth(merchantA.access, { type: 'bearer' })
      .send({ reauthToken: renewed })
      .expect(200);
    const setup = await post('/auth/mfa/totp/setup')
      .send({ challengeToken: enrollment.body.data.challengeToken })
      .expect(200);
    expect(setup.body.data.qrCodeDataUrl).toMatch(/^data:image\/png;base64,/);
  });
  test('MFA changes require a single-use reauthentication grant and revoke sessions on removal', async () => {
    const grant = await reauth(merchantA);
    await post('/auth/mfa/remove')
      .auth(merchantA.access, { type: 'bearer' })
      .send({ reauthToken: grant, method: 'TOTP' })
      .expect(409);
    const enrollment = await post('/auth/mfa/enrollment')
      .auth(merchantA.access, { type: 'bearer' })
      .send({ reauthToken: grant })
      .expect(200);
    const challengeToken = enrollment.body.data.challengeToken as string;
    await post('/auth/mfa/challenge')
      .send({ challengeToken, method: 'SMS', phone: '+14155552671' })
      .expect(200);
    const added = await post('/auth/mfa/verify')
      .send({ challengeToken, code: delivery.messages.at(-1)!.code })
      .expect(200);
    expect(added.body.data.status).toBe('MFA_ENROLLED');
    expect(added.body.data.accessToken).toBeUndefined();
    const removalGrant = await reauth(merchantA);
    await post('/auth/mfa/remove')
      .auth(merchantA.access, { type: 'bearer' })
      .send({ reauthToken: removalGrant, method: 'SMS' })
      .expect(200);
    await get('/auth/me', merchantA).expect(401);
    await loginTotp(merchantA);
  });
  test('database constraints reject cross-tenant references, invalid role scope and non-normalized emails', async () => {
    const registration = await db.registrationFlow.findFirstOrThrow({
      where: { userId: merchantA.id },
    });
    await expect(
      admin.query('UPDATE "UserToken" SET "registrationFlowId"=$1 WHERE "userId"=$2', [
        registration.id,
        merchantB.id,
      ]),
    ).rejects.toMatchObject({ code: '23503' });
    await expect(
      admin.query(
        'INSERT INTO "BusinessProfile" (id,"tenantId","businessName",industry,"updatedAt") VALUES ($1,$2,$3,$4,now())',
        [randomUUID(), randomUUID(), 'Orphan', 'Other'],
      ),
    ).rejects.toMatchObject({ code: '23514' });
    await expect(
      admin.query(
        'INSERT INTO "BusinessProfile" (id,"tenantId","businessName",industry,"otherIndustry","updatedAt") VALUES ($1,$2,$3,$4,$5,now())',
        [randomUUID(), randomUUID(), 'Orphan', 'Other', 'Description'],
      ),
    ).rejects.toMatchObject({ code: '23503' });
    await expect(
      admin.query('UPDATE "MerchantMembership" SET "roleId"=$1 WHERE "userId"=$2', [
        '00000000-0000-4000-8000-000000000001',
        merchantA.id,
      ]),
    ).rejects.toMatchObject({ code: '23514' });
    await expect(
      admin.query('UPDATE "User" SET email=$1 WHERE id=$2', ['UPPER@EXAMPLE.TEST', merchantA.id]),
    ).rejects.toMatchObject({ code: '23514' });
    await expect(
      admin.query('UPDATE "User" SET email=$1 WHERE id=$2', [merchantA.email, merchantB.id]),
    ).rejects.toMatchObject({ code: '23505' });
  });
  test('Super Admin uses TOTP, audited platform access, real counts and unavailable financial sources', async () => {
    const email = `operator-${randomUUID()}@example.test`;
    const result = await provisionAdmin(
      admin,
      { crypto, passwords: app.get(PasswordService) },
      email,
      'https://app.example.test',
      true,
    );
    await deliverAll();
    const accepted = await post('/auth/admin-setup/accept')
      .send({
        token: delivery.token(email, 'admin-invitation'),
        password,
        confirmPassword: password,
      })
      .expect(200);
    superAdmin = {
      email,
      id: result.userId!,
      tenantId: '',
      challengeToken: accepted.body.data.challengeToken,
      access: '',
      csrf: '',
      cookies: [],
      recoveryCodes: [],
    };
    await post('/auth/mfa/challenge')
      .send({ challengeToken: superAdmin.challengeToken, method: 'SMS', phone: '+14155552671' })
      .expect(403);
    const setup = await post('/auth/mfa/totp/setup')
      .send({ challengeToken: superAdmin.challengeToken })
      .expect(200);
    superAdmin.totp = OTPAuth.URI.parse(setup.body.data.otpauthUri) as OTPAuth.TOTP;
    const verified = await post('/auth/mfa/totp/confirm')
      .send({ challengeToken: superAdmin.challengeToken, code: superAdmin.totp.generate() })
      .expect(200);
    Object.assign(superAdmin, issued(verified));
    const metrics = await get('/super-admin/dashboard/metrics', superAdmin).expect(200);
    expect(metrics.body.data.platformGmv).toMatchObject({
      availability: 'unavailable',
      value: null,
    });
    expect(metrics.body.data.activeMerchants.value).toBe(0);
    for (const section of [
      'overview',
      'gmv',
      'payment-health',
      'risk-alerts',
      'settlements',
      'merchant-activity',
    ])
      await get(`/super-admin/dashboard/${section}`, superAdmin).expect(200);
    await admin.query('UPDATE "Merchant" SET status=$1 WHERE id=$2', [
      'ACTIVE',
      merchantA.tenantId,
    ]);
    const actualMetrics = await get('/super-admin/dashboard/metrics', superAdmin).expect(200);
    expect(actualMetrics.body.data.activeMerchants.value).toBe(1);
    await get('/operations/metrics', merchantA).expect(403);
    const activity = await get(
      '/super-admin/dashboard/merchant-activity?pageSize=1&sort=name&direction=asc',
      superAdmin,
    ).expect(200);
    expect(activity.body.data.items).toHaveLength(1);
    expect(activity.body.data.pagination.total).toBeGreaterThan(1);
    expect(activity.body.data.items[0].plan).toBeNull();
    await get(
      '/super-admin/dashboard/metrics?period=custom&start=2026-02-30&end=2026-03-01',
      superAdmin,
    ).expect(400);
    await get('/super-admin/dashboard/merchant-activity?pageSize=101', superAdmin).expect(400);
    await get('/super-admin/dashboard/merchant-activity?sort=unsafe', superAdmin).expect(400);
    expect((await get('/auth/me', superAdmin).expect(200)).body.data.roles).toContain(
      'SUPER_ADMIN',
    );
    const operations = await get('/operations/metrics', superAdmin).expect(200);
    expect(operations.body.data.requests).toBeGreaterThan(0);
    const audits = await admin.query(
      'SELECT id FROM "AuditLog" WHERE "actorId"=$1 AND action LIKE $2',
      [superAdmin.id, 'PLATFORM_DASHBOARD_%'],
    );
    expect(audits.rowCount).toBeGreaterThan(7);
    const flow = await loginFlow(superAdmin);
    await post('/auth/mfa/challenge')
      .send({ challengeToken: flow.challengeToken, method: 'RECOVERY' })
      .expect(200);
    const recovered = await post('/auth/mfa/verify')
      .send({ challengeToken: flow.challengeToken, code: superAdmin.recoveryCodes[0] })
      .expect(200);
    superAdminRecoveryAccess = issued(recovered).access;
    await get('/super-admin/dashboard/metrics', { ...superAdmin, ...issued(recovered) }).expect(
      403,
    );
  });
  test('Products & Store sample APIs enforce Super Admin/TOTP access and document strict contracts', async () => {
    const base = '/super-admin/products-store';
    await get(base + '/catalog').expect(401);
    await get(base + '/catalog', merchantA).expect(403);
    await get(base + '/catalog', { ...superAdmin, access: superAdminRecoveryAccess }).expect(403);
    const catalog = await get(base + '/catalog', superAdmin).expect(200);
    expect(catalog.headers['cache-control']).toBe('no-store');
    expect(catalog.body.data).toMatchObject({
      dataSource: 'FIGMA_SAMPLE',
      isSample: true,
      persistent: false,
      providerDeliveryAvailable: false,
    });
    expect(catalog.body.data.sections).toHaveLength(5);
    const overview = await get(base + '/stores/giant-supply/overview', superAdmin).expect(200);
    expect(
      Object.fromEntries(
        overview.body.data.sections.map((s: { section: string; total: number }) => [
          s.section,
          s.total,
        ]),
      ),
    ).toEqual({ catalogue: 1196, inventory: 1847, orders: 2847, returns: 342, customers: 1456 });
    const docs = await request(app.getHttpServer()).get('/api/docs-json').expect(200);
    const record = docs.body.paths[`${prefix}${base}/stores/{storeId}/records/{section}/{id}`].get;
    expect(record.security).toContainEqual({ bearer: [] });
    expect(record.responses['409'].content['application/json'].schema.$ref).toContain(
      'ErrorResponseDto',
    );
    expect(record.parameters.map((p: { name: string }) => p.name)).toEqual(
      expect.arrayContaining(['storeId', 'section', 'id', 'variant']),
    );
    expect(
      record.responses['200'].content['application/json'].schema.properties.data.$ref,
    ).toContain('StoreDetailDto');
    expect(docs.body.components.schemas.StoreRecordDto.properties.amountCents.type).toBe('number');
    expect(docs.body.components.schemas.CommercePreviewDto.properties.applied.enum).toEqual([
      false,
    ]);
  });
  test('Products & Store lists combine supported filters and reject unsafe or ambiguous query input', async () => {
    const base = '/super-admin/products-store/stores/giant-supply';
    for (const section of ['catalogue', 'inventory', 'orders', 'returns', 'customers']) {
      const result = await get(`${base}/records/${section}`, superAdmin).expect(200);
      expect(result.body.data.items).toHaveLength(10);
    }
    const customer = await get(
      base +
        '/records/customers?q=sarah.johnson&locations=Portland%2C%20OR&minAmountCents=184723&maxAmountCents=184723&minOrders=5&from=2027-07-25&to=2027-07-25',
      superAdmin,
    ).expect(200);
    expect(customer.body.data.items.map((r: { id: string }) => r.id)).toEqual(['CUS-10482']);
    const returns = await get(
      base + '/records/returns?customers=Sarah%20Johnson&statuses=Requested&reasons=Defective',
      superAdmin,
    ).expect(200);
    expect(returns.body.data.items.map((r: { id: string }) => r.id)).toEqual(['RTN-0341']);
    expect(
      (await get(base + '/records/customers?page=146', superAdmin).expect(200)).body.data.items,
    ).toHaveLength(6);
    const choices = await get(base + '/filter-options/returns', superAdmin).expect(200);
    expect(choices.body.data.filters.map((f: { key: string }) => f.key)).toEqual([
      'statuses',
      'reasons',
      'customers',
    ]);
    for (const fields of [
      'page=-1',
      'pageSize=1000',
      'from=2027-02-30',
      'minAmountCents=1.5',
      'minAmountCents=20&maxAmountCents=10',
      'sort=DROP_TABLE',
      'role=SUPER_ADMIN',
      'locations=Portland%2C%20OR',
      'statuses=UNKNOWN',
    ])
      await get(base + '/records/catalogue?' + fields, superAdmin).expect(400);
    await get(base + '/records/returns?minAmountCents=0', superAdmin).expect(400);
    await get(
      '/super-admin/products-store/stores/' + merchantA.tenantId + '/records/customers',
      superAdmin,
    ).expect(404);
    await get(base + '/records/customers', merchantA).expect(403);
    // Merchant B's session was revoked by the earlier session-security case.
    await get(base + '/records/customers', merchantB).expect(401);
  });
  test('Store details, related data and exports never borrow reference identities or unavailable media', async () => {
    const base = '/super-admin/products-store/stores/giant-supply';
    const product = await get(base + '/records/catalogue/WBH-001', superAdmin).expect(200);
    expect(product.body.data.product.gallery).toHaveLength(6);
    expect(
      product.body.data.product.gallery.every(
        (a: { downloadAvailable: boolean }) => !a.downloadAvailable,
      ),
    ).toBe(true);
    const white = await get(base + '/records/inventory/WBH-001?variant=White', superAdmin).expect(
      200,
    );
    expect(white.body.data.inventory).toMatchObject({
      quantitiesAvailable: false,
      current: null,
      available: null,
    });
    expect(white.body.data.record.stock).toBeUndefined();
    const history = await get(
      base + '/records/catalogue/WBH-001/history?pageSize=5',
      superAdmin,
    ).expect(200);
    expect(history.body.data.pagination.total).toBe(5);
    const purchases = await get(
      base + '/customers/CUS-10482/purchases?sort=cents&direction=asc',
      superAdmin,
    ).expect(200);
    expect(purchases.body.data).toMatchObject({
      referenceOrderCount: 12,
      pagination: { total: 5 },
    });
    expect(purchases.body.data.items[0].id).toBe('ORD-2615');
    const unknown = await get(base + '/records/customers/CUS-10483', superAdmin).expect(200);
    expect(unknown.body.data.customer).toBeUndefined();
    expect(JSON.stringify(unknown.body.data)).not.toContain('Sarah');
    expect(
      (await get(base + '/customers/CUS-10483/conversation', superAdmin).expect(200)).body.data,
    ).toMatchObject({ available: false, items: [], deliveryAvailable: false });
    expect(
      (await get(base + '/customers/CUS-10482/conversation?kind=notes', superAdmin).expect(200))
        .body.data.items,
    ).toHaveLength(2);
    await get(
      '/super-admin/products-store/stores/popshop/records/customers/CUS-10482',
      superAdmin,
    ).expect(404);
    const other = await get(
      '/super-admin/products-store/stores/popshop/records/customers',
      superAdmin,
    ).expect(200);
    expect(other.body.data.items[0].title).toBe('Sample customer 1');
    const csv = await get(base + '/orders/ORD-2838/export?format=csv', superAdmin).expect(200);
    expect(csv.body.data.content).toContain('Figma sample');
    expect(csv.body.data.content).toContain('FedEx Express');
    const pdf = await get(base + '/orders/ORD-2838/export?format=pdf', superAdmin).expect(200);
    expect(pdf.body.data.binaryAvailable).toBe(false);
    expect(pdf.body.data.printModel.record.id).toBe('ORD-2838');
  });
  test('Commerce action previews require CSRF for browser cookies, reject mass assignment and never persist business changes', async () => {
    const base = '/super-admin/products-store/stores/giant-supply';
    const preview = (path: string, body: object) =>
      post(base + '/sample-actions/' + path)
        .auth(superAdmin.access, { type: 'bearer' })
        .send(body);
    const countRecords = () =>
      admin.query<{ users: string; merchants: string; memberships: string }>(
        'SELECT (SELECT count(*) FROM "User") AS users,(SELECT count(*) FROM "Merchant") AS merchants,(SELECT count(*) FROM "MerchantMembership") AS memberships',
      );
    const before = (await countRecords()).rows;
    const emails = delivery.emails.length,
      sms = delivery.messages.length;
    const stock = {
      current: 340,
      reserved: 241,
      reason: 'Private sample reason; never stored in audit data',
    };
    const result = await preview('inventory/WBH-001/adjust', stock).expect(200);
    expect(result.body.data).toMatchObject({
      status: 'VALIDATED_PREVIEW',
      applied: false,
      deliveryAttempted: false,
      available: 99,
      change: 95,
    });
    expect(JSON.stringify(result.body)).not.toContain('Private sample reason');
    expect(
      (await get(base + '/records/inventory/WBH-001', superAdmin).expect(200)).body.data.record
        .stock,
    ).toBe(245);
    await preview('inventory/WBH-001/adjust', { ...stock, reserved: 341 }).expect(400);
    await preview('inventory/WBH-001/adjust', { ...stock, variant: 'Blue' }).expect(409);
    await preview('inventory/WBH-001/adjust', { ...stock, role: 'SUPER_ADMIN' }).expect(400);
    await post(base + '/sample-actions/inventory/WBH-001/adjust')
      .auth(superAdmin.access, { type: 'bearer' })
      .set('Cookie', superAdmin.cookies)
      .set('Origin', origin)
      .send(stock)
      .expect(403);
    await post(base + '/sample-actions/inventory/WBH-001/adjust')
      .auth(superAdmin.access, { type: 'bearer' })
      .set('Cookie', superAdmin.cookies)
      .set('Origin', origin)
      .set('X-CSRF-Token', superAdmin.csrf)
      .send(stock)
      .expect(200);
    const returned = await preview('returns/RTN-0341/review', { decision: 'Approved' }).expect(200);
    expect(returned.body.data).toMatchObject({ applied: false, proposedStatus: 'Approved' });
    expect(
      (await get(base + '/records/returns/RTN-0341', superAdmin).expect(200)).body.data.record
        .status,
    ).toBe('Requested');
    await preview('returns/RTN-0339/review', { decision: 'Approved' }).expect(409);
    await preview('records/customers/CUS-10482/remove', { action: 'remove' }).expect(200);
    expect(
      (await get(base + '/records/customers/CUS-10482', superAdmin).expect(200)).body.data.record
        .title,
    ).toBe('Sarah Johnson');
    await preview('records/inventory/WBH-001/remove', { action: 'remove' }).expect(400);
    for (const path of ['notes', 'messages', 'internal-notes']) {
      const note = await preview('customers/CUS-10482/' + path, {
        text: 'Private sample message; do not persist',
      }).expect(200);
      expect(note.body.data.applied).toBe(false);
      expect(JSON.stringify(note.body.data)).not.toContain('Private sample message');
    }
    await preview('customers/CUS-10482/messages', { text: '  ' }).expect(400);
    await preview('customers/CUS-10482/messages', { text: 'x'.repeat(2001) }).expect(400);
    await preview('customers/CUS-10483/messages', { text: 'Unsupported conversation' }).expect(409);
    const segments = await preview('segments', {
      segments: [
        { id: 'local-1', name: 'VIP', rule: 'Spent over', value: '1000' },
        { name: 'Shoes', rule: 'Purchased category', value: 'Shoes' },
      ],
    }).expect(200);
    expect(segments.body.data.segments[1]).toMatchObject({ count: null, countAvailable: false });
    expect((await get(base + '/segments', superAdmin).expect(200)).body.data.items).toEqual([]);
    await preview('segments', {
      segments: [
        { name: 'VIP', rule: 'Spent over', value: '1' },
        { name: 'vip', rule: 'Spent over', value: '1' },
      ],
    }).expect(400);
    await preview('segments', {
      segments: [{ name: 'Role', rule: 'Spent over', value: '1', role: 'SUPER_ADMIN' }],
    }).expect(400);
    expect((await countRecords()).rows).toEqual(before);
    expect(delivery.emails.length).toBe(emails);
    expect(delivery.messages.length).toBe(sms);
    const audit = await admin.query<{ action: string; requestId: string | null }>(
      'SELECT action,"requestId" FROM "AuditLog" WHERE "actorId"=$1 AND action LIKE $2',
      [superAdmin.id, 'PLATFORM_COMMERCE_SAMPLE_%'],
    );
    expect(audit.rows.length).toBeGreaterThan(20);
    expect(JSON.stringify(audit.rows)).not.toContain('Private sample');
  });
  test('Subscription APIs expose four fixed plans, supported filters and no real billing configuration', async () => {
    const base = '/super-admin/subscriptions';
    await get(base + '/overview', merchantA).expect(403);
    const overview = await get(base + '/overview', superAdmin).expect(200);
    expect(overview.body.data).toMatchObject({
      billingAvailable: false,
      planEditingAvailable: false,
      featureConfigurationAvailable: false,
    });
    const list = await get(base + '/plans', superAdmin).expect(200);
    expect(list.body.data.pagination.total).toBe(4);
    const inactive = await get(base + '/plans?status=Inactive', superAdmin).expect(200);
    expect(inactive.body.data.items[0].id).toBe('starter-legacy');
    const detail = await get(base + '/plans/premium', superAdmin).expect(200);
    expect(detail.body.data).toMatchObject({
      plan: { cents: 29900, merchants: 94 },
      totalReferenceFeatures: 17,
      featureDefinitionsAvailable: false,
    });
    await get(base + '/plans/unknown', superAdmin).expect(404);
    await get(base + '/plans?sort=unsafe', superAdmin).expect(400);
    await get(base + '/plans?role=SUPER_ADMIN', superAdmin).expect(400);
    const config = app.get(Configuration),
      previous = config.values.COMMERCE_DATA_SOURCE;
    try {
      config.values.COMMERCE_DATA_SOURCE = 'unavailable';
      expect((await get(base + '/overview', superAdmin).expect(503)).body.error.code).toBe(
        'COMMERCE_SOURCE_UNAVAILABLE',
      );
    } finally {
      config.values.COMMERCE_DATA_SOURCE = previous;
    }
  });
  test('Payments sample lists, details, pagination and exports match the frontend references', async () => {
    const catalog = await get('/super-admin/payments/catalog', superAdmin).expect(200);
    expect(catalog.headers['cache-control']).toBe('no-store');
    expect(catalog.body.data).toMatchObject({
      dataSource: 'FIGMA_SAMPLE',
      isSample: true,
      persistent: false,
    });
    expect(
      Object.fromEntries(
        catalog.body.data.sections.map((row: { section: string; total: number }) => [
          row.section,
          row.total,
        ]),
      ),
    ).toEqual({
      ledger: 1196,
      settlements: 1196,
      pending: 1196,
      refunds: 1196,
      chargebacks: 238,
      failed: 156,
    });
    for (const section of [
      'ledger',
      'settlements',
      'pending',
      'refunds',
      'chargebacks',
      'failed',
    ]) {
      const list = await get(
        `/super-admin/payments/records/${section}?pageSize=10`,
        superAdmin,
      ).expect(200);
      expect(list.body.data.items).toHaveLength(10);
      expect(list.body.data.pagination.page).toBe(1);
    }
    const last = await get('/super-admin/payments/records/failed?page=16', superAdmin).expect(200);
    expect(last.body.data.items).toHaveLength(6);
    const filtered = await get(
      '/super-admin/payments/records/failed?customers=Sarah%20Mitchell&reasons=Insufficient%20funds&minimum=2400&maximum=40000',
      superAdmin,
    ).expect(200);
    expect(filtered.body.data.items.map((row: { id: string }) => row.id)).toEqual(['TXN-78341']);
    const detail = await get('/super-admin/payments/records/ledger/TXN-89453', superAdmin).expect(
      200,
    );
    expect(detail.body.data.overview).toMatchObject({
      amountCents: 34200,
      feesCents: 992,
      netCents: 33208,
    });
    const other = await get('/super-admin/payments/records/ledger/TXN-89462', superAdmin).expect(
      200,
    );
    expect(other.body.data.bank).toBeNull();
    expect(other.body.data.associatedOrder).toBeNull();
    const related = await get(
      '/super-admin/payments/records/settlements/STL-88453/transactions?pageSize=9',
      superAdmin,
    ).expect(200);
    expect(related.body.data.pagination.total).toBe(23);
    expect(related.body.data.items).toHaveLength(9);
    const csv = await get('/super-admin/payments/exports/refunds/RFD-10234', superAdmin).expect(
      200,
    );
    expect(csv.body.data.content).toContain('Figma sample');
    expect(csv.body.data.content).toContain('TXN-89456');
    await get('/super-admin/payments/records/unknown', superAdmin).expect(404);
    await get('/super-admin/payments/records/ledger/unknown', superAdmin).expect(404);
  });
  test('Payments sample authorization, validated filters and source gating fail closed', async () => {
    await get('/super-admin/payments/catalog').expect(401);
    await get('/super-admin/payments/catalog', merchantA).expect(403);
    await get('/super-admin/payments/risk-flags', {
      ...superAdmin,
      access: superAdminRecoveryAccess,
    }).expect(403);
    for (const query of [
      'from=2027-02-30',
      'minimum=400&maximum=20',
      'pageSize=1000',
      'page=-1',
      'minimum=1.5',
      'sort=DROP_TABLE',
      'extra=1',
      'from=2027-07-16&to=2027-07-15',
    ])
      await get('/super-admin/payments/records/ledger?' + query, superAdmin).expect(400);
    await get('/super-admin/payments/risk-flags?minimum=0', superAdmin).expect(400);
    const config = app.get(Configuration);
    const previous = config.values.PAYMENTS_DATA_SOURCE;
    try {
      config.values.PAYMENTS_DATA_SOURCE = 'unavailable';
      const response = await get('/super-admin/payments/catalog', superAdmin).expect(503);
      expect(response.body.error.code).toBe('PAYMENTS_SOURCE_UNAVAILABLE');
    } finally {
      config.values.PAYMENTS_DATA_SOURCE = previous;
    }
    const audits = await admin.query(
      'SELECT count(*)::int AS count FROM "AuditLog" WHERE "actorId"=$1 AND action LIKE $2',
      [superAdmin.id, 'PLATFORM_PAYMENTS_SAMPLE_%'],
    );
    expect(audits.rows[0].count).toBeGreaterThan(10);
  });
  test('Payments sample actions validate only, require CSRF with cookies and preserve the original records', async () => {
    const preview = (path: string, body: object) =>
      post('/super-admin/payments/' + path)
        .auth(superAdmin.access, { type: 'bearer' })
        .send(body);
    const cancelled = await preview('sample-actions/records/failed/TXN-78341', {
      action: 'cancel-retry',
    }).expect(200);
    expect(cancelled.body.data).toMatchObject({
      applied: false,
      status: 'VALIDATED_PREVIEW',
      proposedStatus: 'No retry',
    });
    const original = await get('/super-admin/payments/records/failed/TXN-78341', superAdmin).expect(
      200,
    );
    expect(original.body.data.record.status).toBe('Retry scheduled');
    await preview('sample-actions/records/ledger/TXN-89453', { action: 'retry' }).expect(400);
    await preview('sample-actions/records/pending/TXN-88453', {
      action: 'flag',
      role: 'SUPER_ADMIN',
    }).expect(400);
    await post('/super-admin/payments/sample-actions/records/pending/TXN-88453')
      .auth(merchantA.access, { type: 'bearer' })
      .send({ action: 'flag' })
      .expect(403);
    await post('/super-admin/payments/sample-actions/records/pending/TXN-88453')
      .auth(superAdmin.access, { type: 'bearer' })
      .set('Cookie', superAdmin.cookies)
      .set('Origin', origin)
      .send({ action: 'flag' })
      .expect(403);
    const csrf = await post('/super-admin/payments/sample-actions/records/pending/TXN-88453')
      .auth(superAdmin.access, { type: 'bearer' })
      .set('Cookie', superAdmin.cookies)
      .set('Origin', origin)
      .set('X-CSRF-Token', superAdmin.csrf)
      .send({ action: 'flag' })
      .expect(200);
    expect(csrf.body.data.applied).toBe(false);
    const disabled = await preview('sample-actions/alert-threshold', {
      minutes: 0,
      applyToAll: true,
    }).expect(200);
    expect(disabled.body.data.proposedFlaggedIds).toHaveLength(0);
    await preview('sample-actions/alert-threshold', { minutes: 3, applyToAll: true }).expect(400);
    await preview('sample-actions/alert-threshold', {
      minutes: 30,
      applyToAll: false,
      recordIds: [],
    }).expect(400);
    await preview('sample-actions/alert-threshold', {
      minutes: 30,
      applyToAll: false,
      recordIds: ['TXN-88453', 'TXN-88453'],
    }).expect(400);
    await preview('sample-actions/risk-flags/FLG-9021/dismiss', { reason: '   ' }).expect(400);
    const dismiss = await preview('sample-actions/risk-flags/FLG-9021/dismiss', {
      reason: 'Reviewed illustrative case',
    }).expect(200);
    expect(dismiss.body.data.proposedStatus).toBe('Dismissed');
    await preview('sample-actions/risk-flags/FLG-9021/remove', { unknown: true }).expect(400);
    await preview('sample-actions/risk-flags/FLG-9021/remove', {}).expect(200);
    const flag = await get('/super-admin/payments/risk-flags/FLG-9021', superAdmin).expect(200);
    expect(flag.body.data.flag.status).toBe('Open');
    await preview('sample-actions/refunds', {
      settlementId: 'STL-88453',
      transactionId: 'TXN-89483',
      reason: 'Item not received',
      initiatedBy: 'Client',
    }).expect(200);
    await preview('sample-actions/refunds', {
      settlementId: 'STL-88452',
      transactionId: 'TXN-89483',
      reason: 'Item not received',
      initiatedBy: 'Client',
    }).expect(404);
    await preview('sample-actions/refunds', {
      settlementId: 'STL-88453',
      transactionId: 'TXN-89483',
      reason: 'invented',
      initiatedBy: 'Client',
    }).expect(400);
  });
  test('Payments sample risk and reports expose fixed figures without sending mail or storing financial fixtures', async () => {
    const risk = await get('/super-admin/payments/risk-flags', superAdmin).expect(200);
    expect(risk.body.data.summary).toEqual({ active: 47, critical: 4, review: 12 });
    const filtered = await get(
      '/super-admin/payments/risk-flags?merchants=Apex%20Retail%20Solutions&severities=Critical&flagTypes=High%20refund%20rate',
      superAdmin,
    ).expect(200);
    expect(filtered.body.data.items.map((row: { id: string }) => row.id)).toEqual(['FLG-9021']);
    const related = await get(
      '/super-admin/payments/risk-flags/FLG-9021/transactions?pageSize=9',
      superAdmin,
    ).expect(200);
    expect(related.body.data.pagination.total).toBe(23);
    const missing = await get('/super-admin/payments/risk-flags/FLG-9022', superAdmin).expect(200);
    expect(missing.body.data.riskProfile).toBeNull();
    const reports = await get('/super-admin/payments/reports', superAdmin).expect(200);
    expect(
      reports.body.data.reports.filter((row: { available: boolean }) => row.available),
    ).toHaveLength(5);
    const report = await get(
      '/super-admin/payments/reports/daily?date=2027-07-16',
      superAdmin,
    ).expect(200);
    expect(report.body.data.kpis[0].value).toBe('12,847');
    expect(report.body.data.recalculated).toBe(false);
    expect(
      report.body.data.hourly.filter((row: { count: number | null }) => row.count !== null),
    ).toHaveLength(1);
    const emailsBefore = await db.emailOutbox.count();
    for (const format of ['csv', 'pdf']) {
      const response = await post('/super-admin/payments/reports/daily/export')
        .auth(superAdmin.access, { type: 'bearer' })
        .send({ date: '2027-07-16', format, email: 'no-delivery@example.test' })
        .expect(200);
      expect(response.body.data.emailSent).toBe(false);
      expect(JSON.stringify(response.body.data)).not.toContain('no-delivery@example.test');
      if (format === 'pdf') expect(response.body.data.status).toBe('CLIENT_PRINT_REQUIRED');
      else expect(response.body.data.artifact.content).toContain('1,245,790.40');
    }
    expect(await db.emailOutbox.count()).toBe(emailsBefore);
    await get('/super-admin/payments/reports/daily?date=2027-02-30', superAdmin).expect(400);
    await post('/super-admin/payments/reports/daily/export')
      .auth(superAdmin.access, { type: 'bearer' })
      .send({ date: '2027-07-15', format: 'csv', email: 'bad-address' })
      .expect(400);
    for (const kind of ['weekly', 'monthly', 'settlement', 'profitability']) {
      const response = await get('/super-admin/payments/reports/' + kind, superAdmin).expect(200);
      expect(response.body.data).toMatchObject({ kind, recalculated: false, isSample: true });
      const csv = await post('/super-admin/payments/reports/' + kind + '/export')
        .auth(superAdmin.access, { type: 'bearer' })
        .send({ format: 'csv', email: 'not-sent@example.test' })
        .expect(200);
      expect(csv.body.data.emailSent).toBe(false);
      expect(csv.body.data.artifact.content).toContain('Figma sample');
      expect(JSON.stringify(csv.body)).not.toContain('not-sent@example.test');
      await get('/super-admin/payments/reports/' + kind, merchantA).expect(403);
    }
    await get('/super-admin/payments/reports/settlement?start=2027-02-30', superAdmin).expect(400);
    await get('/super-admin/payments/reports/weekly?pageSize=999', superAdmin).expect(400);
    await get('/super-admin/payments/reports/monthly?start=2027-07-02', superAdmin).expect(400);
    await post('/super-admin/payments/reports/profitability/export')
      .auth(superAdmin.access, { type: 'bearer' })
      .send({ format: 'pdf', sections: [] })
      .expect(400);
    expect(await db.emailOutbox.count()).toBe(emailsBefore);
    const document = await request(app.getHttpServer()).get('/api/docs-json').expect(200);
    expect(document.body.paths['/api/v1/super-admin/payments/records/{section}'].get).toBeDefined();
    expect(document.body.components.schemas.SampleDailyReportDto).toBeDefined();
  });
  test('encrypted outbox retries provider failures without delaying or exposing registration', async () => {
    const email = `outbox-${randomUUID()}@example.test`;
    delivery.failEmail = true;
    await post('/auth/register').send({ email, password, confirmPassword: password }).expect(202);
    const user = await db.user.findUniqueOrThrow({ where: { email } });
    const job = await db.emailOutbox.findFirstOrThrow({ where: { userId: user.id } });
    expect(job.payloadCipher).not.toContain(email);
    await app.get(EmailOutboxService).dispatchOne();
    const failed = await db.emailOutbox.findUniqueOrThrow({ where: { id: job.id } });
    expect(failed.attempts).toBe(1);
    expect(failed.nextAttemptAt.valueOf()).toBeGreaterThan(Date.now());
    delivery.failEmail = false;
    await db.emailOutbox.update({
      where: { id: job.id },
      data: { nextAttemptAt: new Date(Date.now() - 1000) },
    });
    await app.get(EmailOutboxService).dispatchOne();
    expect(await db.emailOutbox.findUnique({ where: { id: job.id } })).toBeNull();
    expect(delivery.token(email, 'verify-email')).toHaveLength(43);
  });
  test('atomic rate limiting and session revocation', async () => {
    const limiter = app.get(RateLimiter);
    const key = randomUUID();
    const results = await Promise.allSettled(
      Array.from({ length: 6 }, () => limiter.hit('test', key, 3, 60)),
    );
    expect(results.filter((result) => result.status === 'fulfilled')).toHaveLength(3);
    await loginTotp(merchantA);
    const first = merchantA.access;
    await loginTotp(merchantA);
    await post('/auth/logout-all').auth(merchantA.access, { type: 'bearer' }).send({}).expect(200);
    await get('/auth/me', merchantA).expect(401);
    await get('/auth/me', { ...merchantA, access: first }).expect(401);
  });
  test('email resend cooldowns and validation errors expose safe authoritative metadata', async () => {
    const email = `resend-${randomUUID()}@example.test`;
    const created = await post('/auth/register')
      .send({ email, password, confirmPassword: password })
      .expect(202);
    expect(created.body.data.resendAfter).toBe(45);
    const known = await post('/auth/verify-email/resend').send({ email }).expect(429);
    expect(Number(known.headers['retry-after'])).toBeGreaterThan(0);
    const absent = `absent-${randomUUID()}@example.test`;
    await post('/auth/verify-email/resend').send({ email: absent }).expect(202);
    const unknown = await post('/auth/verify-email/resend').send({ email: absent }).expect(429);
    expect(unknown.body.error.code).toBe(known.body.error.code);
    const invalid = await post('/auth/register')
      .send({ email: 'invalid', password: 'secret-invalid', confirmPassword: 'wrong' })
      .expect(400);
    expect(invalid.body.error.fields.email).toEqual(['Please check this field.']);
    expect(JSON.stringify(invalid.body)).not.toContain('secret-invalid');
  });
  test('repeated authenticator setup preserves the QR secret and reports remaining challenge lifetime', async () => {
    const email = `setup-${randomUUID()}@example.test`;
    const registered = await post('/auth/register')
      .send({ email, password, confirmPassword: password })
      .expect(202);
    await deliverAll();
    await post('/auth/verify-email')
      .send({ token: delivery.token(email, 'verify-email') })
      .expect(200);
    const verified = await claim(registered);
    expect(verified.body.data.availableMethods).not.toContain('SMS');
    expect(verified.body.data.unavailableMethods).toContainEqual({
      method: 'SMS',
      code: 'SMS_UNAVAILABLE',
    });
    const first = await post('/auth/mfa/totp/setup')
      .send({ challengeToken: verified.body.data.challengeToken })
      .expect(200);
    const second = await post('/auth/mfa/totp/setup')
      .send({ challengeToken: verified.body.data.challengeToken })
      .expect(200);
    expect(second.body.data.otpauthUri).toBe(first.body.data.otpauthUri);
    expect(second.body.data.expiresIn).toBeLessThanOrEqual(first.body.data.expiresIn);
    expect(second.body.data.expiresIn).toBeGreaterThan(0);
  });
  test('trusts proxy IP metadata only with the backend-only credential', async () => {
    const values = app.get(Configuration).values;
    const previous = values.AUTH_PROXY_SECRET;
    values.AUTH_PROXY_SECRET = 'p'.repeat(64);
    try {
      await post('/auth/register')
        .set('X-Xelen-Proxy-Key', values.AUTH_PROXY_SECRET)
        .set('X-Xelen-Client-IP', '203.0.113.10')
        .send({ email: 'invalid' })
        .expect(400);
      const trusted = crypto.digest('rate-limit', 'request-ip:203.0.113.10');
      expect(await db.rateLimitBucket.findUnique({ where: { key: trusted } })).not.toBeNull();
      await post('/auth/register')
        .set('X-Xelen-Proxy-Key', 'forged')
        .set('X-Xelen-Client-IP', '203.0.113.11')
        .send({ email: 'invalid' })
        .expect(400);
      const forged = crypto.digest('rate-limit', 'request-ip:203.0.113.11');
      expect(await db.rateLimitBucket.findUnique({ where: { key: forged } })).toBeNull();
    } finally {
      values.AUTH_PROXY_SECRET = previous;
    }
  });

  test('signup continuation requires cookie proof, survives refresh and grants only one MFA handoff', async () => {
    const email = `continuation-${randomUUID()}@example.test`;
    const registered = await post('/auth/register')
      .send({ email, password, confirmPassword: password })
      .expect(202);
    const base = `/auth/registration/${registered.body.data.registrationFlowId}`;
    const cookies = cookiesFrom(registered);
    const rawCookie = cookies
      .find((cookie) => cookie.startsWith('xelen_registration='))!
      .split('=')[1]!;
    const row = await db.registrationFlow.findUniqueOrThrow({
      where: { id: registered.body.data.registrationFlowId },
    });
    expect(row.cookieHash).not.toBe(rawCookie);
    expect(row.cookieHash).toBe(crypto.digest('registration-cookie', rawCookie));
    expect(
      (registered.headers['set-cookie'] as unknown as string[]).find((value) =>
        value.startsWith('xelen_registration='),
      ),
    ).toMatch(/HttpOnly.*SameSite=Lax/);
    expect(cookies.some((value) => value.startsWith('xelen_refresh='))).toBe(false);
    await get('/auth/me').set('Cookie', cookies).expect(401);
    await get(`${base}/status`).expect(401);
    await get(`/auth/registration/${randomUUID()}/status`).set('Cookie', cookies).expect(401);
    await get(`${base}/status`)
      .set('Cookie', ['xelen_registration=' + 'x'.repeat(43)])
      .expect(401);
    const pending = await get(`${base}/status`).set('Cookie', cookies).expect(200);
    expect(pending.body.data).toMatchObject({ status: 'PENDING', email });
    await continuationRequest(`${base}/claim`, registered).send({}).expect(409);
    await post(`${base}/claim`).set('Cookie', cookies).send({}).expect(403);
    await deliverAll();
    const verified = await post('/auth/verify-email')
      .send({ token: delivery.token(email, 'verify-email') })
      .expect(200);
    expect(verified.body.data).toEqual({ status: 'EMAIL_VERIFIED' });
    expect(verified.headers['set-cookie']).toBeUndefined();
    expect(await db.mfaChallenge.count({ where: { userId: row.userId! } })).toBe(0);
    // A newly loaded original tab still has the cookie and its non-secret selector.
    expect((await get(`${base}/status`).set('Cookie', cookies).expect(200)).body.data.status).toBe(
      'VERIFIED',
    );
    const claims = await Promise.all([
      continuationRequest(`${base}/claim`, registered).send({}),
      continuationRequest(`${base}/claim`, registered).send({}),
    ]);
    expect(claims.map((response) => response.status).sort()).toEqual([200, 409]);
    const successful = claims.find((response) => response.status === 200)!;
    expect(successful.body.data.status).toBe('MFA_ENROLLMENT_REQUIRED');
    expect(successful.body.data.accessToken).toBeUndefined();
    expect(
      (successful.headers['set-cookie'] as unknown as string[]).some((cookie) =>
        cookie.startsWith('xelen_registration=;'),
      ),
    ).toBe(true);
    expect(await db.mfaChallenge.count({ where: { userId: row.userId!, consumedAt: null } })).toBe(
      1,
    );
    await continuationRequest(`${base}/claim`, registered).send({}).expect(409);
    expect((await get(`${base}/status`).set('Cookie', cookies).expect(200)).body.data.status).toBe(
      'CLAIMED',
    );
  });

  test('duplicate requests are inert and a newer browser signup supersedes the previous account', async () => {
    const email = `duplicate-flow-${randomUUID()}@example.test`;
    const original = await post('/auth/register')
      .send({ email, password, confirmPassword: password })
      .expect(202);
    const duplicate = await post('/auth/register')
      .send({ email, password, confirmPassword: password })
      .expect(202);
    expect(Object.keys(original.body.data).sort()).toEqual(Object.keys(duplicate.body.data).sort());
    const duplicateRow = await db.registrationFlow.findUniqueOrThrow({
      where: { id: duplicate.body.data.registrationFlowId },
    });
    expect(duplicateRow.userId).toBeNull();
    await db.rateLimitBucket.deleteMany();
    const inertResend = await continuationRequest('/auth/verify-email/resend', duplicate)
      .send({ email, registrationFlowId: duplicateRow.id })
      .expect(202);
    expect(inertResend.body.data).toMatchObject({
      status: 'REQUEST_ACCEPTED',
      registrationFlowId: duplicateRow.id,
      expiresIn: 3600,
    });
    expect(
      await db.emailOutbox.count({
        where: { userId: (await db.user.findUniqueOrThrow({ where: { email } })).id },
      }),
    ).toBe(1);
    await deliverAll();
    await post('/auth/verify-email')
      .send({ token: delivery.token(email, 'verify-email') })
      .expect(200);
    const duplicateBase = `/auth/registration/${duplicateRow.id}`;
    expect(
      (await get(`${duplicateBase}/status`).set('Cookie', cookiesFrom(duplicate)).expect(200)).body
        .data.status,
    ).toBe('PENDING');
    await continuationRequest(`${duplicateBase}/claim`, duplicate).send({}).expect(409);
    await post(`/auth/registration/${original.body.data.registrationFlowId}/claim`)
      .set('Cookie', cookiesFrom(duplicate))
      .set('Origin', origin)
      .set(
        'X-CSRF-Token',
        decodeURIComponent(
          cookiesFrom(duplicate)
            .find((value) => value.startsWith('xelen_csrf='))!
            .slice(11),
        ),
      )
      .send({})
      .expect(401);
    const next = await continuationRequest('/auth/register', original)
      .send({ email: `newer-${randomUUID()}@example.test`, password, confirmPassword: password })
      .expect(202);
    expect(next.body.data.registrationFlowId).not.toBe(original.body.data.registrationFlowId);
    expect(
      (
        await get(`/auth/registration/${original.body.data.registrationFlowId}/status`)
          .set('Cookie', cookiesFrom(original))
          .expect(200)
      ).body.data.status,
    ).toBe('EXPIRED');
    await continuationRequest(
      `/auth/registration/${original.body.data.registrationFlowId}/claim`,
      original,
    )
      .send({})
      .expect(410);
  });

  test('authorized resend renews its continuation, invalidates old links and keeps email-only resend generic', async () => {
    const email = `flow-resend-${randomUUID()}@example.test`;
    const registered = await post('/auth/register')
      .send({ email, password, confirmPassword: password })
      .expect(202);
    await deliverAll();
    const old = delivery.token(email, 'verify-email');
    const id = registered.body.data.registrationFlowId as string;
    await db.registrationFlow.update({
      where: { id },
      data: { expiresAt: new Date(Date.now() + 60000) },
    });
    await db.rateLimitBucket.deleteMany();
    const renewed = await continuationRequest('/auth/verify-email/resend', registered)
      .send({ email, registrationFlowId: id })
      .expect(202);
    expect(renewed.body.data).toMatchObject({ registrationFlowId: id, expiresIn: 3600 });
    expect(
      (await db.registrationFlow.findUniqueOrThrow({ where: { id } })).expiresAt.getTime(),
    ).toBeGreaterThan(Date.now() + 3500000);
    await post('/auth/verify-email').send({ token: old }).expect(401);
    await deliverAll();
    await post('/auth/verify-email')
      .send({ token: delivery.token(email, 'verify-email') })
      .expect(200);
    await claim(renewed);
  });

  test('expired continuation cannot verify or claim and legacy email links retain their prior MFA behavior', async () => {
    const email = `expired-flow-${randomUUID()}@example.test`;
    const registered = await post('/auth/register')
      .send({ email, password, confirmPassword: password })
      .expect(202);
    await deliverAll();
    await db.registrationFlow.update({
      where: { id: registered.body.data.registrationFlowId },
      data: { expiresAt: new Date(Date.now() - 1000) },
    });
    const status = await get(`/auth/registration/${registered.body.data.registrationFlowId}/status`)
      .set('Cookie', cookiesFrom(registered))
      .expect(200);
    expect(status.body.data).toEqual({ status: 'EXPIRED', expiresIn: 0 });
    await continuationRequest(
      `/auth/registration/${registered.body.data.registrationFlowId}/claim`,
      registered,
    )
      .send({})
      .expect(410);
    await post('/auth/verify-email')
      .send({ token: delivery.token(email, 'verify-email') })
      .expect(401);
    const legacyEmail = `legacy-${randomUUID()}@example.test`;
    await post('/auth/register')
      .send({ email: legacyEmail, password, confirmPassword: password })
      .expect(202);
    await deliverAll();
    const legacy = delivery.token(legacyEmail, 'verify-email');
    await admin.query('UPDATE "UserToken" SET "registrationFlowId"=NULL WHERE "tokenHash"=$1', [
      crypto.digest('email-verification', legacy),
    ]);
    const verified = await post('/auth/verify-email').send({ token: legacy }).expect(200);
    expect(verified.body.data.status).toBe('MFA_ENROLLMENT_REQUIRED');
    expect(verified.body.data.challengeToken).toHaveLength(43);
  });
  test('password reset cancels pending signup continuations and their issued MFA challenges', async () => {
    const candidate = await pending();
    expect(
      await db.registrationFlow.count({ where: { userId: candidate.id, cancelledAt: null } }),
    ).toBe(1);
    await post('/auth/forgot-password').send({ email: candidate.email }).expect(202);
    await deliverAll();
    await post('/auth/reset-password')
      .send({
        token: delivery.token(candidate.email, 'reset-password'),
        password,
        confirmPassword: password,
      })
      .expect(200);
    expect(
      await db.registrationFlow.count({ where: { userId: candidate.id, cancelledAt: null } }),
    ).toBe(0);
    await post('/auth/mfa/totp/setup')
      .send({ challengeToken: candidate.challengeToken })
      .expect(401);
  });
  test('aggregated overview matches section contracts and membership names respect tenant policies', async () => {
    const overview = await get('/super-admin/dashboard/overview', superAdmin).expect(200);
    const metrics = await get('/super-admin/dashboard/metrics', superAdmin).expect(200);
    expect(overview.body.data.metrics).toEqual(metrics.body.data);
    expect(overview.body.data.gmv).toEqual(
      (await get('/super-admin/dashboard/gmv', superAdmin).expect(200)).body.data,
    );
    expect(overview.body.data.paymentHealth).toEqual(
      (await get('/super-admin/dashboard/payment-health', superAdmin).expect(200)).body.data,
    );
    expect(overview.body.data.riskAlerts).toEqual(
      (await get('/super-admin/dashboard/risk-alerts', superAdmin).expect(200)).body.data,
    );
    expect(overview.body.data.settlements).toEqual(
      (await get('/super-admin/dashboard/settlements', superAdmin).expect(200)).body.data,
    );
    const merchant = await loginTotp(merchantA);
    const me = await get('/auth/me', merchant).expect(200);
    expect(me.body.data.memberships).toHaveLength(1);
    expect(me.body.data.memberships[0]).toMatchObject({
      tenantId: merchant.tenantId,
      name: expect.any(String),
      status: 'ACTIVE',
    });
    expect(
      me.body.data.memberships.some(
        (item: { tenantId: string }) => item.tenantId === merchantB.tenantId,
      ),
    ).toBe(false);
  });
  test('explicit operator conversion preserves identity and business data, revokes access, and requires fresh TOTP', async () => {
    const identity = await registerTotp();
    const recoveryCode = identity.recoveryCodes[0];
    await request(app.getHttpServer())
      .patch(`${prefix}/merchants/${identity.tenantId}/business-profile`)
      .auth(identity.access, { type: 'bearer' })
      .send({
        businessName: 'Preserved business',
        industry: 'Other',
        otherIndustry: 'Conversion fixture',
      })
      .expect(200);
    const previousFlow = await loginFlow(identity);
    const userBefore = await db.user.findUniqueOrThrow({ where: { id: identity.id } });
    const methodBefore = await db.mfaMethod.findMany({ where: { userId: identity.id } });
    const recoveryBefore = await db.recoveryCode.findMany({
      where: { userId: identity.id },
      orderBy: { id: 'asc' },
    });
    const businessBefore = await admin.query('SELECT * FROM "Merchant" WHERE id=$1', [
      identity.tenantId,
    ]);
    const profileBefore = await admin.query('SELECT * FROM "BusinessProfile" WHERE "tenantId"=$1', [
      identity.tenantId,
    ]);
    const result = await convertMerchantToSuperAdmin(admin, identity.email, identity.id);
    expect(result).toMatchObject({
      status: 'CONVERTED',
      revokedMemberships: 1,
      revokedSessions: 1,
    });
    expect(
      isDeepStrictEqual(
        await db.user.findUniqueOrThrow({ where: { id: identity.id } }),
        userBefore,
      ),
    ).toBe(true);
    expect(
      isDeepStrictEqual(
        await db.mfaMethod.findMany({ where: { userId: identity.id } }),
        methodBefore,
      ),
    ).toBe(true);
    expect(
      isDeepStrictEqual(
        await db.recoveryCode.findMany({ where: { userId: identity.id }, orderBy: { id: 'asc' } }),
        recoveryBefore,
      ),
    ).toBe(true);
    expect(
      (await admin.query('SELECT * FROM "Merchant" WHERE id=$1', [identity.tenantId])).rows,
    ).toEqual(businessBefore.rows);
    expect(
      (
        await admin.query('SELECT * FROM "BusinessProfile" WHERE "tenantId"=$1', [
          identity.tenantId,
        ])
      ).rows,
    ).toEqual(profileBefore.rows);
    expect(
      (
        await admin.query('SELECT status FROM "MerchantMembership" WHERE "userId"=$1', [
          identity.id,
        ])
      ).rows,
    ).toEqual([{ status: 'REVOKED' }]);
    await get('/auth/me', identity).expect(401);
    await post('/auth/refresh')
      .set('Cookie', identity.cookies)
      .set('Origin', origin)
      .set('X-CSRF-Token', identity.csrf)
      .send({})
      .expect(401);
    await post('/auth/mfa/challenge')
      .send({ challengeToken: previousFlow.challengeToken, method: 'TOTP' })
      .expect(401);
    await loginTotp(identity);
    const me = await get('/auth/me', identity).expect(200);
    expect(me.body.data).toMatchObject({
      roles: ['SUPER_ADMIN'],
      permissions: ['platform.dashboard.read'],
      memberships: [],
      dashboard: '/admin/master-dashboard',
      mfaMethod: 'TOTP',
      emailVerified: true,
    });
    await get('/super-admin/dashboard/overview', identity).expect(200);
    await get(`/merchants/${identity.tenantId}/business-profile`, identity).expect(404);
    const events = await admin.query(
      'SELECT action,"actorId" FROM "AuditLog" WHERE "requestId"=$1 ORDER BY action',
      [result.requestId],
    );
    expect(events.rows).toEqual([
      { action: 'MERCHANT_MEMBERSHIP_REVOKED_BY_OPERATOR', actorId: null },
      { action: 'SUPER_ADMIN_GRANTED_BY_OPERATOR', actorId: null },
    ]);
    expect(await convertMerchantToSuperAdmin(admin, identity.email, identity.id)).toEqual({
      status: 'ALREADY_SUPER_ADMIN',
      revokedMemberships: 0,
      revokedSessions: 0,
    });
    await get('/auth/me', identity).expect(200);
    expect(
      (
        await admin.query('SELECT count(*)::int AS count FROM "AuditLog" WHERE "requestId"=$1', [
          result.requestId,
        ])
      ).rows[0].count,
    ).toBe(2);
    const recoveryFlow = await loginFlow(identity);
    await post('/auth/mfa/challenge')
      .send({ challengeToken: recoveryFlow.challengeToken, method: 'RECOVERY' })
      .expect(200);
    const recovered = await post('/auth/mfa/verify')
      .send({ challengeToken: recoveryFlow.challengeToken, code: recoveryCode })
      .expect(200);
    await get('/super-admin/dashboard/overview', { ...identity, ...issued(recovered) }).expect(403);
  });
  test('operator conversion fails closed for mismatched identity, unverified email or missing authenticator', async () => {
    const identity = await registerTotp();
    await expect(convertMerchantToSuperAdmin(admin, identity.email, randomUUID())).rejects.toThrow(
      'must match exactly',
    );
    await admin.query('UPDATE "User" SET "emailVerifiedAt"=NULL WHERE id=$1', [identity.id]);
    await expect(convertMerchantToSuperAdmin(admin, identity.email, identity.id)).rejects.toThrow(
      'must match exactly',
    );
    await admin.query('UPDATE "User" SET "emailVerifiedAt"=now() WHERE id=$1', [identity.id]);
    await admin.query('DELETE FROM "MfaMethod" WHERE "userId"=$1', [identity.id]);
    await expect(convertMerchantToSuperAdmin(admin, identity.email, identity.id)).rejects.toThrow(
      'confirmed authenticator',
    );
    expect(
      (
        await admin.query('SELECT status FROM "MerchantMembership" WHERE "userId"=$1', [
          identity.id,
        ])
      ).rows,
    ).toEqual([{ status: 'ACTIVE' }]);
    expect(await db.userRole.count({ where: { userId: identity.id } })).toBe(0);
    expect(
      (
        await admin.query(
          'SELECT count(*)::int AS count FROM "AuditLog" WHERE "entityId"=$1 AND action=$2',
          [identity.id, 'SUPER_ADMIN_GRANTED_BY_OPERATOR'],
        )
      ).rows[0].count,
    ).toBe(0);
  });
  test('staging fixture data is labelled, idempotent, isolated from accounts, and detects collisions', async () => {
    const usersBefore = await db.user.count();
    const membershipsBefore = await admin.query(
      'SELECT count(*)::int AS count FROM "MerchantMembership"',
    );
    expect(await seedStagingFixtures(admin)).toEqual({ inserted: 12, existing: 0, total: 12 });
    const before = await admin.query(
      'SELECT id,name,status,"createdAt","updatedAt" FROM "Merchant" WHERE id = ANY($1::uuid[]) ORDER BY id',
      [stagingFixtures.map((item) => item.id)],
    );
    expect(await seedStagingFixtures(admin)).toEqual({ inserted: 0, existing: 12, total: 12 });
    const after = await admin.query(
      'SELECT id,name,status,"createdAt","updatedAt" FROM "Merchant" WHERE id = ANY($1::uuid[]) ORDER BY id',
      [stagingFixtures.map((item) => item.id)],
    );
    expect(after.rows).toEqual(before.rows);
    expect(await db.user.count()).toBe(usersBefore);
    expect(
      (await admin.query('SELECT count(*)::int AS count FROM "MerchantMembership"')).rows,
    ).toEqual(membershipsBefore.rows);
    const activity = await get(
      '/super-admin/dashboard/merchant-activity?status=DEMO_SEEDED&pageSize=10',
      superAdmin,
    ).expect(200);
    expect(activity.body.data.pagination).toMatchObject({ total: 12, totalPages: 2 });
    expect(
      activity.body.data.items.every(
        (item: { isDemo: boolean; plan: string | null }) => item.isDemo && item.plan === null,
      ),
    ).toBe(true);
    const values = app.get(Configuration).values;
    const environment = values.DATABASE_ENVIRONMENT;
    try {
      values.DATABASE_ENVIRONMENT = 'production';
      expect(
        (
          await get(
            '/super-admin/dashboard/merchant-activity?status=DEMO_SEEDED',
            superAdmin,
          ).expect(200)
        ).body.data.items,
      ).toEqual([]);
    } finally {
      values.DATABASE_ENVIRONMENT = environment;
    }
    const fixture = stagingFixtures[0]!;
    await admin.query('UPDATE "Merchant" SET name=$1 WHERE id=$2', [
      'Changed existing fixture',
      fixture.id,
    ]);
    await expect(seedStagingFixtures(admin)).rejects.toThrow('Fixture ID collision');
    expect(
      (await admin.query('SELECT name FROM "Merchant" WHERE id=$1', [fixture.id])).rows[0].name,
    ).toBe('Changed existing fixture');
    await admin.query('UPDATE "Merchant" SET name=$1 WHERE id=$2', [fixture.name, fixture.id]);
  });

  test('rejects historical password-only sessions and requires the enrolled factor on the next login', async () => {
    const identity = await registerTotp();
    await get('/auth/me', identity).expect(200);
    const claims = app.get(JwtService).decode<{ sid: string }>(identity.access);
    await admin.query('UPDATE "Session" SET "mfaKind"=NULL WHERE id=$1', [claims.sid]);
    await get('/auth/me', identity).expect(401);
    await post('/auth/refresh')
      .set('Cookie', identity.cookies)
      .set('Origin', origin)
      .set('X-CSRF-Token', identity.csrf)
      .send({})
      .expect(401);
    expect((await loginFlow(identity)).status).toBe('MFA_REQUIRED');
    await loginTotp(identity);
    expect((await get('/auth/me', identity).expect(200)).body.data).toMatchObject({
      mfaVerified: true,
      mfaMethod: 'TOTP',
    });
  });
  test('admin invitations require explicit password creation, cannot be replayed and never issue sessions before TOTP', async () => {
    const services = { crypto, passwords: app.get(PasswordService) };
    const email = `admin-setup-${randomUUID()}@example.test`;
    expect(await provisionAdmin(admin, services, email, 'https://app.example.test')).toEqual({
      status: 'READY',
    });
    expect(await db.user.findUnique({ where: { email } })).toBeNull();
    const created = await provisionAdmin(admin, services, email, 'https://app.example.test', true);
    const userId = created.userId!;
    await deliverAll();
    const token = delivery.token(email, 'admin-invitation');
    const context = await post('/auth/admin-setup/context').send({ token }).expect(200);
    expect(context.body.data).toMatchObject({
      passwordAction: 'CREATE',
      maskedEmail: 'a•••@example.test',
    });
    expect(context.body.data.expiresIn).toBeGreaterThan(86000);
    expect(context.headers['set-cookie']).toBeUndefined();
    expect(context.headers['cache-control']).toBe('no-store');
    expect((await db.user.findUniqueOrThrow({ where: { id: userId } })).emailVerifiedAt).toBeNull();
    expect(await db.session.count({ where: { userId } })).toBe(0);
    await post('/auth/admin-setup/accept')
      .send({ token, password: 'weak', confirmPassword: 'weak' })
      .expect(400);
    await post('/auth/admin-setup/accept')
      .send({ token, password, confirmPassword: 'different' })
      .expect(400);
    await post('/auth/admin-setup/accept')
      .send({ token, password, confirmPassword: password, role: 'SUPER_ADMIN' })
      .expect(400);
    await post('/auth/admin-setup/accept')
      .send({ token, password, confirmPassword: password })
      .set('Origin', 'https://evil.example')
      .expect(403);
    const accepted = await post('/auth/admin-setup/accept')
      .send({ token, password, confirmPassword: password })
      .expect(200);
    expect(accepted.body.data).toMatchObject({
      status: 'MFA_ENROLLMENT_REQUIRED',
      availableMethods: ['TOTP'],
      expiresIn: 600,
    });
    expect(accepted.body.data.accessToken).toBeUndefined();
    expect(accepted.headers['set-cookie']).toBeUndefined();
    await post('/auth/admin-setup/context').send({ token }).expect(401);
    await post('/auth/admin-setup/accept')
      .send({ token, password, confirmPassword: password })
      .expect(401);
    await get('/auth/me').expect(401);
    // Even with a verified email and valid password, ordinary login cannot mint initial admin enrollment.
    await post('/auth/login').send({ email, password }).expect(403);
    const challengeToken = accepted.body.data.challengeToken as string;
    const setup = await post('/auth/mfa/totp/setup').send({ challengeToken }).expect(200);
    const repeat = await post('/auth/mfa/totp/setup').send({ challengeToken }).expect(200);
    expect(repeat.body.data.otpauthUri).toBe(setup.body.data.otpauthUri);
    const totp = OTPAuth.URI.parse(setup.body.data.otpauthUri) as OTPAuth.TOTP;
    const result = await post('/auth/mfa/totp/confirm')
      .send({ challengeToken, code: totp.generate() })
      .expect(200);
    expect(result.body.data.recoveryCodes).toHaveLength(10);
    const identity: Identity = {
      email,
      id: userId,
      tenantId: '',
      challengeToken,
      totp,
      ...issued(result),
    };
    expect((await get('/auth/me', identity).expect(200)).body.data).toMatchObject({
      email,
      roles: ['SUPER_ADMIN'],
      memberships: [],
      mfaMethod: 'TOTP',
    });
    await get('/super-admin/dashboard/overview', identity).expect(200);
    await expect(
      resendAdminSetup(admin, services, userId, email, 'https://app.example.test', true),
    ).rejects.toThrow('Completed accounts');
    await expect(
      provisionAdmin(admin, services, email, 'https://app.example.test', true),
    ).rejects.toThrow('already registered');
    await loginTotp(identity);
  });

  test('handover dry run, atomic rollback, account history, independent factors and completed reruns are safe', async () => {
    const services = { crypto, passwords: app.get(PasswordService) };
    const source = await registerTotp();
    await convertMerchantToSuperAdmin(admin, source.email, source.id);
    await loginTotp(source);
    const oldChallenge = await loginFlow(source);
    await post('/auth/forgot-password').send({ email: source.email }).expect(202);
    await deliverAll();
    const oldReset = delivery.token(source.email, 'reset-password');
    const before = await db.user.findUniqueOrThrow({ where: { id: source.id } });
    const oldMethods = await db.mfaMethod.findMany({ where: { userId: source.id } });
    const recovery = source.recoveryCodes[0]!;
    const input = {
      expectedUserId: source.id,
      currentEmail: source.email,
      asadEmail: source.email,
      taphaEmail: `tapha-${randomUUID()}@example.test`,
      origin: 'https://app.example.test',
    };
    expect((await handoverAdmins(admin, services, input)).status).toBe('READY');
    expect(await db.user.findUniqueOrThrow({ where: { id: source.id } })).toEqual(before);
    await expect(
      handoverAdmins(admin, services, { ...input, expectedUserId: randomUUID() }, true),
    ).rejects.toThrow('does not exist');
    await expect(
      handoverAdmins(admin, services, { ...input, taphaEmail: merchantA.email }, true),
    ).rejects.toThrow('already in use');
    // Inject a transactional outbox failure after account changes; every mutation must roll back.
    const failing = new Proxy(admin, {
      get(target, key) {
        if (key === 'query')
          return (sql: string, params?: unknown[]) => {
            if (sql.startsWith('INSERT INTO "EmailOutbox"'))
              throw new Error('Controlled outbox failure');
            return target.query(sql, params);
          };
        return Reflect.get(target, key);
      },
    });
    await expect(handoverAdmins(failing, services, input, true)).rejects.toThrow(
      'Controlled outbox failure',
    );
    expect(await db.user.findUniqueOrThrow({ where: { id: source.id } })).toEqual(before);
    expect(await db.mfaMethod.findMany({ where: { userId: source.id } })).toEqual(oldMethods);
    const handover = await handoverAdmins(admin, services, input, true);
    expect(handover.status).toBe('HANDED_OVER');
    if (handover.status !== 'HANDED_OVER') throw new Error('Expected committed handover');
    const tapha = await db.user.findUniqueOrThrow({ where: { id: source.id } });
    expect(tapha).toMatchObject({
      email: input.taphaEmail,
      passwordHash: before.passwordHash,
      status: 'PENDING',
      emailVerifiedAt: null,
      createdAt: before.createdAt,
    });
    expect(handover.asadUserId).not.toBe(source.id);
    expect(await db.mfaMethod.count({ where: { userId: source.id } })).toBe(0);
    expect(await db.recoveryCode.count({ where: { userId: source.id, usedAt: null } })).toBe(0);
    expect(await db.userRole.count({ where: { userId: source.id } })).toBe(1);
    expect(await db.merchantMembership.count({ where: { userId: handover.asadUserId } })).toBe(0);
    await get('/auth/me', source).expect(401);
    await post('/auth/refresh')
      .set('Cookie', source.cookies)
      .set('Origin', origin)
      .set('X-CSRF-Token', source.csrf)
      .send({})
      .expect(401);
    await post('/auth/mfa/totp/setup')
      .send({ challengeToken: oldChallenge.challengeToken })
      .expect(401);
    await post('/auth/reset-password')
      .send({ token: oldReset, password, confirmPassword: password })
      .expect(401);
    await deliverAll();
    const taphaToken = delivery.token(input.taphaEmail, 'admin-mfa-reset');
    const asadToken = delivery.token(input.asadEmail, 'admin-invitation');
    expect(taphaToken).not.toBe(asadToken);
    expect(
      (await post('/auth/admin-setup/context').send({ token: taphaToken }).expect(200)).body.data
        .passwordAction,
    ).toBe('CONFIRM');
    await post('/auth/admin-setup/accept')
      .send({ token: taphaToken, password: 'wrong' })
      .expect(401);
    expect(
      (await post('/auth/admin-setup/context').send({ token: taphaToken }).expect(200)).body.data
        .passwordAction,
    ).toBe('CONFIRM');
    const taphaAccepted = await post('/auth/admin-setup/accept')
      .send({ token: taphaToken, password })
      .expect(200);
    const asadPassword = 'Independent-password2!';
    const asadAccepted = await post('/auth/admin-setup/accept')
      .send({ token: asadToken, password: asadPassword, confirmPassword: asadPassword })
      .expect(200);
    const enroll = async (challengeToken: string, invalidCode?: string) => {
      const setup = await post('/auth/mfa/totp/setup').send({ challengeToken }).expect(200);
      const factor = OTPAuth.URI.parse(setup.body.data.otpauthUri) as OTPAuth.TOTP;
      if (invalidCode && factor.validate({ token: invalidCode, window: 1 }) === null)
        await post('/auth/mfa/totp/confirm')
          .send({ challengeToken, code: invalidCode })
          .expect(401);
      const confirmed = await post('/auth/mfa/totp/confirm')
        .send({ challengeToken, code: factor.generate() })
        .expect(200);
      return { factor, confirmed };
    };
    const t = await enroll(taphaAccepted.body.data.challengeToken, source.totp!.generate());
    const a = await enroll(asadAccepted.body.data.challengeToken, t.factor.generate());
    expect(t.factor.secret.base32).not.toBe(source.totp!.secret.base32);
    expect(a.factor.secret.base32).not.toBe(t.factor.secret.base32);
    expect(t.confirmed.body.data.recoveryCodes).toHaveLength(10);
    expect(a.confirmed.body.data.recoveryCodes).toHaveLength(10);
    expect(t.confirmed.body.data.recoveryCodes).not.toContain(recovery);
    const taphaIdentity = {
      ...source,
      email: input.taphaEmail,
      ...issued(t.confirmed),
      totp: t.factor,
    };
    const asadIdentity = {
      ...source,
      id: handover.asadUserId,
      ...issued(a.confirmed),
      email: input.asadEmail,
      totp: a.factor,
    };
    expect((await get('/auth/me', taphaIdentity).expect(200)).body.data.id).toBe(source.id);
    expect((await get('/auth/me', asadIdentity).expect(200)).body.data.id).toBe(
      handover.asadUserId,
    );
    const after = await db.user.findUniqueOrThrow({ where: { id: source.id } });
    expect(after.passwordHash).toBe(before.passwordHash);
    const auditEvents = await admin.query(
      'SELECT action,"actorId" FROM "AuditLog" WHERE "requestId"=$1',
      [handover.requestId],
    );
    expect(auditEvents.rows).toHaveLength(3);
    expect(auditEvents.rows.every((row: { actorId: string | null }) => row.actorId === null)).toBe(
      true,
    );
    expect((await handoverAdmins(admin, services, input, true)).status).toBe('ALREADY_HANDED_OVER');
    expect(await db.user.findUniqueOrThrow({ where: { id: source.id } })).toEqual(after);
    await get('/auth/me', taphaIdentity).expect(200);
    await get('/auth/me', asadIdentity).expect(200);
    await post('/auth/login').send({ email: input.asadEmail, password }).expect(401);
    await post('/auth/login').send({ email: input.asadEmail, password: asadPassword }).expect(200);
  });

  test('expired, purpose-confused and concurrently consumed administrator grants fail closed; resend replaces pending QR', async () => {
    const services = { crypto, passwords: app.get(PasswordService) };
    const email = `pending-admin-${randomUUID()}@example.test`;
    const created = await provisionAdmin(admin, services, email, 'https://app.example.test', true);
    const userId = created.userId!;
    await deliverAll();
    const token = delivery.token(email, 'admin-invitation');
    await post('/auth/verify-email').send({ token }).expect(401);
    await post('/auth/reset-password')
      .send({ token, password, confirmPassword: password })
      .expect(401);
    await post('/auth/admin-setup/context')
      .send({ token: 'z'.repeat(43) })
      .expect(401);
    await db.userToken.updateMany({
      where: { userId },
      data: { expiresAt: new Date(Date.now() - 1000) },
    });
    await post('/auth/admin-setup/context').send({ token }).expect(401);
    await post('/auth/admin-setup/accept')
      .send({ token, password, confirmPassword: password })
      .expect(401);
    await resendAdminSetup(admin, services, userId, email, 'https://app.example.test', true);
    await deliverAll();
    const renewed = delivery.token(email, 'admin-invitation');
    expect(renewed).not.toBe(token);
    await db.rateLimitBucket.deleteMany();
    const responses = await Promise.all(
      [1, 2].map(() =>
        post('/auth/admin-setup/accept').send({
          token: renewed,
          password,
          confirmPassword: password,
        }),
      ),
    );
    expect(responses.map((response) => response.status).sort()).toEqual([200, 401]);
    const challengeToken = responses.find((response) => response.status === 200)!.body.data
      .challengeToken as string;
    await post('/auth/mfa/totp/setup').send({ challengeToken }).expect(200);
    await resendAdminSetup(admin, services, userId, email, 'https://app.example.test', true);
    await post('/auth/mfa/totp/setup').send({ challengeToken }).expect(401);
    await post('/auth/admin-setup/accept')
      .send({ token: renewed, password, confirmPassword: password })
      .expect(401);
    expect(await db.session.count({ where: { userId } })).toBe(0);
    // Purpose-valid but non-admin, ordinary verification and old unbound enrollment cannot elevate a user.
    const merchant = await pending();
    const raw = crypto.token();
    await db.userToken.create({
      data: {
        userId: merchant.id,
        purpose: 'ADMIN_INVITATION',
        tokenHash: crypto.digest('admin-invitation', raw),
        expiresAt: new Date(Date.now() + 60000),
      },
    });
    await post('/auth/admin-setup/context').send({ token: raw }).expect(401);
    await admin.query(
      'INSERT INTO "UserRole" ("userId","roleId") SELECT $1,id FROM "Role" WHERE name=\'SUPER_ADMIN\'',
      [merchant.id],
    );
    await post('/auth/mfa/totp/setup')
      .send({ challengeToken: merchant.challengeToken })
      .expect(401);
    await post('/auth/login').send({ email: merchant.email, password }).expect(403);
    await db.rateLimitBucket.deleteMany();
    const latest = await db.userToken.findFirstOrThrow({
      where: { userId, purpose: 'ADMIN_INVITATION', usedAt: null },
    });
    await db.userToken.update({
      where: { id: latest.id },
      data: { expiresAt: new Date(Date.now() + 60000) },
    });
    await deliverAll();
    const live = delivery.token(email, 'admin-invitation');
    for (let i = 0; i < 5; i++)
      await post('/auth/admin-setup/accept').send({ token: live, password: 'weak' }).expect(400);
    await post('/auth/admin-setup/accept')
      .send({ token: live, password, confirmPassword: password })
      .expect(429);
  });
});
