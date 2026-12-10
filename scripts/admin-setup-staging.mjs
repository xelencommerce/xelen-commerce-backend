import pg from 'pg';
import { selectProfile } from './db-profile.mjs';
import { Configuration } from '../src/config/environment.ts';
import { CryptoService } from '../src/infrastructure/security/crypto.service.ts';
import { PasswordService } from '../src/modules/auth/password.service.ts';
import { DeliveryService } from '../src/infrastructure/email/delivery.service.ts';
import { handoverAdmins, provisionAdmin, resendAdminSetup } from './admin-setup-operator.ts';

let client;
try {
  const { env, values } = selectProfile('staging');
  const operator = new URL(values.MIGRATION_DATABASE_URL ?? '');
  const runtime = new URL(values.DATABASE_URL);
  if (
    operator.hostname.includes('-pooler.') ||
    operator.hostname !== runtime.hostname.replace('-pooler.', '.') ||
    operator.pathname !== runtime.pathname ||
    operator.searchParams.get('sslmode') !== 'verify-full' ||
    ['xelen_app', 'xelen_inspector'].includes(operator.username)
  )
    throw new Error('Use the verified direct staging operator connection.');
  Object.assign(process.env, env);
  const args = process.argv.slice(2);
  const action = args[0] ?? 'handover';
  const apply = args.includes('--apply');
  const flags = new Set([
    '--apply',
    '--workers-upgraded',
    '--delivery-confirmed',
    '--confirm-handover',
  ]);
  if (
    !['handover', 'resend', 'provision', 'delivery-check'].includes(action) ||
    args.slice(1).some((arg) => !flags.has(arg))
  )
    throw new Error('Choose handover, provision or resend. Default is a read-only dry run.');
  if (
    apply &&
    (!args.includes('--workers-upgraded') ||
      (action !== 'delivery-check' && !args.includes('--delivery-confirmed')) ||
      (action === 'handover' && !args.includes('--confirm-handover')))
  )
    throw new Error(
      'Apply requires explicit approval, upgraded workers, confirmed delivery and handover confirmation.',
    );
  const config = new Configuration();
  if (apply) new DeliveryService(config).requireEmail();
  const services = { crypto: new CryptoService(config), passwords: new PasswordService() };
  client = new pg.Client({
    connectionString: operator.toString(),
    connectionTimeoutMillis: 20000,
    statement_timeout: 15000,
    enableChannelBinding: true,
    options: '-c TimeZone=UTC',
  });
  await client.connect();
  if (!client.connection.stream.encrypted || !client.connection.stream.authorized)
    throw new Error('Verified TLS required.');
  const origin = process.env.ADMIN_SETUP_ORIGIN ?? 'https://xelen-commerce-frontend.vercel.app';
  let result;
  if (action === 'delivery-check') {
    if (apply) {
      const delivery = new DeliveryService(config);
      await delivery.deliveryCheck('taphafaye152@gmail.com');
      await delivery.deliveryCheck('zellencommerce@gmail.com');
    }
    result = { status: apply ? 'PROVIDER_ACCEPTED_CHECK_RECEIPT' : 'READY', accountChanges: 0 };
  } else if (action === 'handover')
    result = await handoverAdmins(
      client,
      services,
      {
        expectedUserId: process.env.ADMIN_EXPECTED_USER_ID ?? '',
        currentEmail: 'zellencommerce@gmail.com',
        taphaEmail: 'taphafaye152@gmail.com',
        asadEmail: 'zellencommerce@gmail.com',
        origin,
      },
      apply,
    );
  else if (action === 'resend')
    result = await resendAdminSetup(
      client,
      services,
      process.env.ADMIN_EXPECTED_USER_ID ?? '',
      process.env.ADMIN_EMAIL ?? '',
      origin,
      apply,
    );
  else
    result = await provisionAdmin(client, services, process.env.ADMIN_EMAIL ?? '', origin, apply);
  console.log(
    JSON.stringify({
      environment: 'staging',
      branch: values.NEON_BRANCH_ID,
      dryRun: !apply,
      ...result,
    }),
  );
} catch {
  console.error(
    'Administrator setup command refused or failed. No partial transaction was committed. Check the reviewed identity, email conflicts, migration and operator configuration; no secrets are printed.',
  );
  process.exitCode = 1;
} finally {
  await client?.end();
}
