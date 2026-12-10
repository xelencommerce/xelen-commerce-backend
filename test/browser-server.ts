/** Isolated browser-test fixture server. Never imported by application or production entry points. */
import 'reflect-metadata';
import 'dotenv/config';
import { Body, Controller, Get, Post, Query } from '@nestjs/common';
import pg from 'pg';
import { seedStagingFixtures } from '../scripts/staging-fixtures.js';
import { Test } from '@nestjs/testing';
import { DatabaseService } from '../src/infrastructure/database/database.service.js';
import { AppModule } from '../src/app.module.js';
import { configureApplication } from '../src/bootstrap.js';
import { DeliveryService } from '../src/infrastructure/email/delivery.service.js';
import { EmailOutboxService } from '../src/infrastructure/email/email-outbox.service.js';
import { Public } from '../src/common/decorators/access.js';
import { ApiError } from '../src/common/exceptions/api-error.js';
import { StagingAdminReview } from '../src/modules/auth/staging-admin-review.js';
for (const name of ['TEST_DATABASE_URL', 'TEST_MIGRATION_DATABASE_URL']) {
  const value = new URL(process.env[name] ?? '');
  if (!['127.0.0.1', 'localhost'].includes(value.hostname) || value.pathname !== '/xelen_test')
    throw new Error('Browser fixtures require the isolated local xelen_test database.');
}
Object.assign(process.env, {
  NODE_ENV: 'test',
  DATABASE_ENVIRONMENT: 'local',
  DATABASE_URL: process.env.TEST_DATABASE_URL,
  PORT: '4010',
  HOST: '127.0.0.1',
  EMAIL_PROVIDER: 'disabled',
  SMS_PROVIDER: 'disabled',
  FRONTEND_URL: 'http://127.0.0.1:5180',
  CORS_ORIGINS: 'http://127.0.0.1:5180',
  DOCS_ENABLED: 'false',
  AUTH_PROXY_SECRET: '',
});
const operator = new pg.Client({ connectionString: process.env.TEST_MIGRATION_DATABASE_URL });
await operator.connect();
await seedStagingFixtures(operator);
process.once('SIGTERM', () => {
  void operator.end();
});
process.once('SIGINT', () => {
  void operator.end();
});
const inbox = new Map<string, { purpose: string; token: string }[]>();
const reviewEmails = new Map<string, Date>();
const fixtureDelivery = {
  requireEmail() {},
  requireSms() {
    throw new ApiError(503, 'SMS_UNAVAILABLE', 'SMS is not configured.');
  },
  email(to: string, purpose: string, token: string) {
    const items = inbox.get(to) ?? [];
    items.push({ purpose, token });
    inbox.set(to, items);
    return Promise.resolve();
  },
  sms() {
    return Promise.reject(new ApiError(503, 'SMS_UNAVAILABLE', 'SMS is not configured.'));
  },
};
@Controller('__test')
class TestInbox {
  constructor(
    private readonly outbox: EmailOutboxService,
    private readonly db: DatabaseService,
  ) {}
  @Public()
  @Post('review-access')
  async reviewAccess(@Body('email') email: string, @Body('enabled') enabled: boolean) {
    if (
      typeof email !== 'string' ||
      !/^workspace-operator-[0-9a-f-]{36}@example\.test$/.test(email)
    )
      throw new ApiError(403, 'FIXTURE_ONLY', 'Fixture account required.');
    const existing = await this.db.user.findUnique({
      where: { email },
      include: { platformRoles: { include: { role: true } } },
    });
    if (
      !existing ||
      existing.status !== 'ACTIVE' ||
      !existing.emailVerifiedAt ||
      !existing.platformRoles.some((item) => item.role.name === 'SUPER_ADMIN')
    )
      throw new ApiError(403, 'FIXTURE_ONLY', 'Verified operator fixture required.');
    if (enabled) reviewEmails.set(email, new Date(Date.now() + 3600000));
    else reviewEmails.delete(email);
    return { status: 'FIXTURE_REVIEW_UPDATED' };
  }
  @Public()
  @Post('platform-role')
  async platformRole(@Body('email') email: string) {
    if (
      typeof email !== 'string' ||
      !/^workspace-operator-[0-9a-f-]{36}@example\.test$/.test(email)
    )
      throw new ApiError(403, 'FIXTURE_ONLY', 'Fixture account required.');
    // Only an isolated, newly registered test identity; real email verification and TOTP still follow.
    const result = await operator.query(
      'INSERT INTO "UserRole" ("userId","roleId") SELECT u.id,r.id FROM "User" u CROSS JOIN "Role" r WHERE u.email=$1 AND u.status=$2 AND u."emailVerifiedAt" IS NULL AND r.name=$3 ON CONFLICT DO NOTHING',
      [email, 'PENDING', 'SUPER_ADMIN'],
    );
    if (!result.rowCount) throw new ApiError(403, 'FIXTURE_ONLY', 'New fixture account required.');
    return { status: 'FIXTURE_ROLE_ASSIGNED' };
  }
  @Public()
  @Post('reset-limits')
  async resetLimits() {
    await this.db.rateLimitBucket.deleteMany();
    return { status: 'RESET' };
  }
  @Public()
  @Get('inbox')
  async get(@Query('email') email: string) {
    for (let index = 0; index < 30; index++) await this.outbox.dispatchOne();
    return inbox.get(email) ?? [];
  }
}
const module = await Test.createTestingModule({ imports: [AppModule], controllers: [TestInbox] })
  .overrideProvider(DeliveryService)
  .useValue(fixtureDelivery)
  .overrideProvider(StagingAdminReview)
  .useValue({
    until(user: { email: string; roles: string[] }) {
      const until = reviewEmails.get(user.email);
      return user.roles.includes('SUPER_ADMIN') && until && until > new Date() ? until : undefined;
    },
  })
  .compile();
const app = module.createNestApplication({ bodyParser: false, logger: false });
configureApplication(app);
await app.init();
await app.get(DatabaseService).rateLimitBucket.deleteMany();
await app.listen(4010, '127.0.0.1');
console.log('Isolated browser fixture API ready on 127.0.0.1:4010 (local xelen_test only).');
