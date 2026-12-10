/** Isolated browser-test fixture server. Never imported by application or production entry points. */
import 'reflect-metadata';
import 'dotenv/config';
import { Body, Controller, Get, Post, Query } from '@nestjs/common';
import pg from 'pg';
import { provisionAdmin } from '../scripts/admin-setup-operator.js';
import { CryptoService } from '../src/infrastructure/security/crypto.service.js';
import { PasswordService } from '../src/modules/auth/password.service.js';
import { seedStagingFixtures } from '../scripts/staging-fixtures.js';
import { Test } from '@nestjs/testing';
import { DatabaseService } from '../src/infrastructure/database/database.service.js';
import { AppModule } from '../src/app.module.js';
import { configureApplication } from '../src/bootstrap.js';
import { DeliveryService } from '../src/infrastructure/email/delivery.service.js';
import { EmailOutboxService } from '../src/infrastructure/email/email-outbox.service.js';
import { Public } from '../src/common/decorators/access.js';
import { ApiError } from '../src/common/exceptions/api-error.js';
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
    private readonly crypto: CryptoService,
    private readonly passwords: PasswordService,
  ) {}
  @Public()
  @Post('admin-invitation')
  async platformRole(@Body('email') email: string) {
    if (
      typeof email !== 'string' ||
      !/^workspace-operator-[0-9a-f-]{36}@example\.test$/.test(email)
    )
      throw new ApiError(403, 'FIXTURE_ONLY', 'Fixture account required.');
    await provisionAdmin(
      operator,
      { crypto: this.crypto, passwords: this.passwords },
      email,
      'https://app.example.test',
      true,
    );
    return { status: 'FIXTURE_INVITATION_QUEUED' };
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
const module = await Test.createTestingModule({
  imports: [AppModule],
  controllers: [TestInbox],
  providers: [PasswordService],
})
  .overrideProvider(DeliveryService)
  .useValue(fixtureDelivery)
  .compile();
const app = module.createNestApplication({ bodyParser: false, logger: false });
configureApplication(app);
await app.init();
await app.get(DatabaseService).rateLimitBucket.deleteMany();
await app.listen(4010, '127.0.0.1');
console.log('Isolated browser fixture API ready on 127.0.0.1:4010 (local xelen_test only).');
