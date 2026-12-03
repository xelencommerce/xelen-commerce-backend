import pg from 'pg';
import { selectProfile } from './db-profile.mjs';
import { seedStagingFixtures } from './staging-fixtures.ts';

let client;
try {
  // selectProfile validates the project, pinned staging branch, host, database and TLS.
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
    throw new Error('Use the direct privileged connection to the pinned staging database.');
  client = new pg.Client({
    connectionString: operator.toString(),
    connectionTimeoutMillis: 20000,
    statement_timeout: 15000,
    enableChannelBinding: true,
  });
  await client.connect();
  if (!client.connection.stream.encrypted || !client.connection.stream.authorized)
    throw new Error('Verified Neon TLS is required.');
  const result = await seedStagingFixtures(client);
  console.log(
    JSON.stringify({
      environment: 'staging',
      branch: values.NEON_BRANCH_ID,
      ...result,
    }),
  );
} catch (error) {
  console.error(
    'Staging fixtures failed. Existing accounts, memberships, and authentication records were not modified.',
  );
  if (error instanceof Error && error.message.startsWith('Fixture ID collision'))
    console.error(error.message);
  process.exitCode = 1;
} finally {
  await client?.end();
}
