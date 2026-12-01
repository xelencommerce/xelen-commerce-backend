import 'reflect-metadata';
import { readFileSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { parse } from 'dotenv';
import { randomBytes, randomUUID } from 'node:crypto';
import { Test } from '@nestjs/testing';
import type { INestApplication } from '@nestjs/common';
import request, { type Response } from 'supertest';
import pg from 'pg';
import * as OTPAuth from 'otpauth';
import { AppModule } from '../../src/app.module.js';
import { Configuration } from '../../src/config/environment.js';
import { configureApplication } from '../../src/bootstrap.js';
import { DatabaseService } from '../../src/infrastructure/database/database.service.js';
import { DeliveryService } from '../../src/infrastructure/email/delivery.service.js';
import { EmailOutboxService } from '../../src/infrastructure/email/email-outbox.service.js';

/** Explicitly invoked staging-only fixtures. Never loaded into the production application. */
class FixtureDelivery {
  messages: { email: string; token: string }[] = [];
  requireEmail() {}
  requireSms() {}
  async email(email: string, _purpose: string, token: string) {
    this.messages.push({ email, token });
  }
}
interface Identity {
  id: string;
  email: string;
  tenantId: string;
  access: string;
}
const password = randomBytes(32).toString('base64url') + 'Aa1!';
const runId = randomUUID();
const delivery = new FixtureDelivery();
const outcomes: Record<string, unknown> = {
  runId,
  branch: 'staging',
  realEmailDelivery: false,
  realSmsDelivery: false,
  fixtureDelivery: true,
};
let app: INestApplication;
let admin: pg.Client;
const endpoint = '/api/v1';
const post = (path: string) => request(app.getHttpServer()).post(endpoint + path);
const get = (path: string, identity?: Identity) => {
  const req = request(app.getHttpServer()).get(endpoint + path);
  return identity ? req.auth(identity.access, { type: 'bearer' }) : req;
};
async function start() {
  const module = await Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(DeliveryService)
    .useValue(delivery)
    .compile();
  app = module.createNestApplication({ bodyParser: false, logger: false });
  configureApplication(app);
  await app.init();
}
async function register(platform = false): Promise<Identity> {
  const email = `neon-staging-${platform ? 'platform' : 'merchant'}-${runId}@example.test`;
  const registered = await post('/auth/register')
    .send({ email, password, confirmPassword: password })
    .expect(202);
  const user = await admin.query(
    'SELECT id,status,"emailVerifiedAt" FROM public."User" WHERE email=$1',
    [email],
  );
  expect(user.rows[0].status).toBe('PENDING');
  expect(user.rows[0].emailVerifiedAt).toBeNull();
  expect(
    (await admin.query('SELECT id FROM public."Session" WHERE "userId"=$1', [user.rows[0].id]))
      .rowCount,
  ).toBe(0);
  await post('/auth/login').send({ email, password }).expect(401);
  if (platform)
    await admin.query(
      'INSERT INTO public."UserRole" ("userId","roleId") SELECT $1,id FROM public."Role" WHERE name=$2',
      [user.rows[0].id, 'SUPER_ADMIN'],
    );
  await app.get(EmailOutboxService).dispatchOne();
  const message = delivery.messages.find((item) => item.email === email);
  if (!message) throw new Error('Expected isolated fixture delivery; no token is printed.');
  const verified = await post('/auth/verify-email').send({ token: message.token }).expect(200);
  expect(verified.body.data).toEqual({ status: 'EMAIL_VERIFIED' });
  const cookies = ((registered.headers['set-cookie'] ?? []) as unknown as string[]).map(
    (value) => value.split(';')[0]!,
  );
  const csrf = cookies.find((value) => /^(?:__Host-)?xelen_csrf=/.test(value))?.split('=')[1] ?? '';
  const continuation = await post(
    `/auth/registration/${registered.body.data.registrationFlowId}/claim`,
  )
    .set('Cookie', cookies)
    .set('Origin', app.get(Configuration).corsOrigins[0]!)
    .set('X-CSRF-Token', decodeURIComponent(csrf))
    .send({})
    .expect(200);
  expect(continuation.body.data.status).toBe('MFA_ENROLLMENT_REQUIRED');
  expect(continuation.body.data.accessToken).toBeUndefined();
  const challengeToken = continuation.body.data.challengeToken as string;
  const setup = await post('/auth/mfa/totp/setup').send({ challengeToken }).expect(200);
  const totp = OTPAuth.URI.parse(setup.body.data.otpauthUri) as OTPAuth.TOTP;
  const confirmed: Response = await post('/auth/mfa/totp/confirm')
    .send({ challengeToken, code: totp.generate() })
    .expect(200);
  expect(confirmed.body.data.status).toBe('AUTHENTICATED');
  const memberships = await admin.query(
    'SELECT "tenantId" FROM public."MerchantMembership" WHERE "userId"=$1',
    [user.rows[0].id],
  );
  return {
    email,
    id: user.rows[0].id,
    tenantId: memberships.rows[0].tenantId,
    access: confirmed.body.data.accessToken,
  };
}
beforeAll(async () => {
  const env = parse(readFileSync('.env.neon.staging'));
  if (
    env.DATABASE_ENVIRONMENT !== 'staging' ||
    env.NEON_BRANCH_NAME !== 'staging' ||
    env.NEON_PROJECT_ID !== 'tiny-unit-42456338'
  )
    throw new Error('Only the explicitly configured Neon staging profile is permitted.');
  const actual = spawnSync(
    'npx',
    [
      '--yes',
      'neon@latest',
      'connection-string',
      'staging',
      '--project-id',
      env.NEON_PROJECT_ID,
      '--database-name',
      'neondb',
      '--role-name',
      'neondb_owner',
      '--ssl',
      'verify-full',
      '--output',
      'json',
      '--no-analytics',
    ],
    { encoding: 'utf8', timeout: 30000 },
  );
  if (actual.status !== 0)
    throw new Error('Read-only Neon branch verification failed; no cloud tests were run.');
  let value: unknown;
  try {
    value = JSON.parse(actual.stdout);
  } catch {
    value = actual.stdout.trim();
  }
  if (
    typeof value !== 'string' ||
    new URL(value).hostname !== new URL(env.MIGRATION_DATABASE_URL!).hostname ||
    new URL(env.DATABASE_URL!).hostname.replace('-pooler.', '.') !== new URL(value).hostname
  )
    throw new Error('Staging endpoint mismatch; refusing all test writes.');
  Object.assign(process.env, env, {
    NODE_ENV: 'test',
    REDIS_URL: '',
    CORS_ORIGINS: 'http://localhost:5173',
  });
  outcomes.branchId = env.NEON_BRANCH_ID;
  admin = new pg.Client({
    connectionString: env.MIGRATION_DATABASE_URL,
    connectionTimeoutMillis: 20000,
    enableChannelBinding: true,
  });
  await admin.connect();
  if (
    (await admin.query('SELECT count(*)::int AS count FROM public."EmailOutbox"')).rows[0].count !==
    0
  )
    throw new Error('Staging has pending deliveries. Refusing to consume them with test fixtures.');
  await start();
});
afterAll(async () => {
  await app?.close();
  await admin?.end();
});
test('staging persists verified sessions and tenant data through restart while enforcing authorization', async () => {
  await get('/health/live').expect(200);
  await get('/health/ready').expect(200);
  outcomes.health = 'passed';
  console.info('Cloud phase: health endpoints passed');
  await get('/super-admin/dashboard/metrics').expect(401);
  const merchant = await register();
  console.info('Cloud phase: merchant registration, email ownership fixture and real TOTP passed');
  const platform = await register(true);
  console.info('Cloud phase: operator-authorized platform fixture TOTP passed');
  const me = await get('/auth/me', merchant).expect(200);
  expect(me.body.data.memberships[0].tenantId).toBe(merchant.tenantId);
  outcomes.registrationEmailOwnershipMfaAndMe = 'passed using isolated delivery fixture';
  for (const identity of [merchant, platform])
    await request(app.getHttpServer())
      .patch(`${endpoint}/merchants/${identity.tenantId}/business-profile`)
      .auth(identity.access, { type: 'bearer' })
      .send({
        businessName: `[NEON STAGING FIXTURE] ${identity === merchant ? 'Merchant A' : 'Merchant B'} ${runId}`,
        industry: 'Other',
        otherIndustry: 'Isolated cloud integration verification',
      })
      .expect(200);
  await get(`/merchants/${merchant.tenantId}/business-profile`, merchant).expect(200);
  await get(`/merchants/${platform.tenantId}/business-profile`, merchant).expect(404);
  await get('/super-admin/dashboard/metrics', merchant).expect(403);
  outcomes.merchantIsolation = 'passed';
  const db = app.get(DatabaseService);
  expect(await db.merchant.findMany()).toEqual([]);
  expect(
    await db.tenant(merchant.id, merchant.tenantId, (tx) =>
      tx.businessProfile.findFirst({ where: { tenantId: platform.tenantId } }),
    ),
  ).toBeNull();
  outcomes.pooledRuntimeRls = 'passed';
  console.info('Cloud phase: merchant and pooled transaction isolation passed');
  for (const section of [
    'overview',
    'metrics',
    'gmv',
    'payment-health',
    'risk-alerts',
    'settlements',
    'merchant-activity',
  ]) {
    const result = await get(`/super-admin/dashboard/${section}`, platform).expect(200);
    if (section === 'gmv') expect(result.body.data.availability).toBe('unavailable');
  }
  outcomes.superAdminDashboard = 'passed with real TOTP fixture session';
  console.info('Cloud phase: all seven platform dashboard endpoints passed');
  await app.close();
  await start();
  await get('/health/ready').expect(200);
  await get('/auth/me', merchant).expect(200);
  const persisted = await get(`/merchants/${merchant.tenantId}/business-profile`, merchant).expect(
    200,
  );
  expect(persisted.body.data.profile.businessName).toContain(runId);
  outcomes.persistedAcrossApplicationRestart = 'passed';
  console.info('Cloud phase: database persistence and session restoration after restart passed');
  for (const identity of [merchant, platform]) {
    await post('/auth/logout-all').auth(identity.access, { type: 'bearer' }).send({}).expect(200);
    await get('/auth/me', identity).expect(401);
  }
  outcomes.logoutRevocation = 'passed';
  outcomes.fixtureUserCount = 2;
  writeFileSync('.local/neon/staging-api-results.json', JSON.stringify(outcomes, null, 2) + '\n', {
    mode: 0o600,
  });
});
