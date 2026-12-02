import pg from 'pg';
import { selectProfile } from './db-profile.mjs';
import { convertMerchantToSuperAdmin } from './convert-admin-account.ts';

let client;
try {
  const { values } = selectProfile('staging');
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
  client = new pg.Client({
    connectionString: operator.toString(),
    connectionTimeoutMillis: 20000,
    statement_timeout: 15000,
    enableChannelBinding: true,
  });
  await client.connect();
  if (!client.connection.stream.encrypted || !client.connection.stream.authorized)
    throw new Error('Verified staging TLS is required.');
  const result = await convertMerchantToSuperAdmin(
    client,
    process.env.ADMIN_EMAIL ?? '',
    process.env.ADMIN_EXPECTED_USER_ID ?? '',
  );
  console.log(JSON.stringify({ environment: 'staging', branch: values.NEON_BRANCH_ID, ...result }));
} catch {
  console.error(
    'Staging conversion failed. No partial conversion was committed; review the account and operator configuration.',
  );
  process.exitCode = 1;
} finally {
  await client?.end();
}
