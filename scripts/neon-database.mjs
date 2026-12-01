import pg from 'pg';
import { randomUUID } from 'node:crypto';
import { selectProfile } from './db-profile.mjs';

const [profile, action] = process.argv.slice(2);
if (
  !['staging', 'production'].includes(profile) ||
  !['inspect', 'provision', 'verify', 'inspection-access'].includes(action)
)
  throw new Error('Use staging|production and inspect|provision|verify|inspection-access.');
const { values } = selectProfile(profile);
const ownerUrl = values.MIGRATION_DATABASE_URL;
const owner = new URL(ownerUrl ?? '');
const runtime = new URL(values.DATABASE_URL);
const inspector = new URL(values.READONLY_DATABASE_URL ?? '');
if (
  owner.hostname.includes('-pooler.') ||
  owner.hostname !== runtime.hostname.replace('-pooler.', '.') ||
  owner.pathname !== runtime.pathname ||
  inspector.hostname !== owner.hostname ||
  inspector.pathname !== owner.pathname ||
  runtime.username !== 'xelen_app' ||
  inspector.username !== 'xelen_inspector'
)
  throw new Error(
    'Expected direct operator, restricted runtime, and inspection connections to the same database/branch.',
  );
const db = new pg.Client({
  connectionString: ownerUrl,
  connectionTimeoutMillis: 20000,
  statement_timeout: 15000,
  enableChannelBinding: true,
});
const quote = (value) => '"' + value.replaceAll('"', '""') + '"';
const secrets = [
  ownerUrl,
  values.DATABASE_URL,
  values.READONLY_DATABASE_URL,
  owner.password,
  runtime.password,
  inspector.password,
].filter(Boolean);
const sanitize = (message) =>
  secrets.reduce((text, secret) => text.replaceAll(secret, '[REDACTED]'), String(message));
try {
  await db.connect();
  if (!db.connection.stream.encrypted || !db.connection.stream.authorized)
    throw new Error('Verified client-to-Neon TLS is required.');
  console.log(`Profile ${profile}; verified TLS; branch ${values.NEON_BRANCH_ID}.`);
  if (action === 'inspect') {
    await db.query('BEGIN READ ONLY');
    const tables = await db.query(
      "SELECT schemaname,tablename FROM pg_tables WHERE schemaname NOT IN ('pg_catalog','information_schema') AND schemaname NOT LIKE 'pg_%' ORDER BY 1,2",
    );
    const counts = [];
    for (const table of tables.rows) {
      const count = await db.query(
        `SELECT count(*)::text AS count FROM ${quote(table.schemaname)}.${quote(table.tablename)}`,
      );
      counts.push({ ...table, count: count.rows[0].count });
    }
    console.log(JSON.stringify({ tables: counts }));
    await db.query('ROLLBACK');
  } else if (action === 'provision') {
    const tables = await db.query(
      "SELECT count(*)::int AS count FROM pg_tables WHERE schemaname NOT IN ('pg_catalog','information_schema') AND schemaname NOT LIKE 'pg_%'",
    );
    if (tables.rows[0].count)
      throw new Error(
        'Provisioning is restricted to an inspected empty branch. Existing data requires explicit review.',
      );
    await db.query('BEGIN');
    for (const url of [runtime, inspector]) {
      const password = decodeURIComponent(url.password);
      if (!/^[A-Za-z0-9_-]{43}$/.test(password))
        throw new Error('Use a generated 32-byte role password.');
      const existing = await db.query('SELECT rolname FROM pg_roles WHERE rolname=$1', [
        url.username,
      ]);
      if (existing.rowCount)
        throw new Error('Role already exists; existing passwords and grants were not changed.');
      await db.query(
        `CREATE ROLE ${quote(url.username)} LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS NOINHERIT PASSWORD '${password}'`,
      );
      await db.query(
        `GRANT CONNECT ON DATABASE ${quote(decodeURIComponent(owner.pathname.slice(1)))} TO ${quote(url.username)}`,
      );
    }
    await db.query('COMMIT');
    console.log(
      'Restricted runtime and inspection roles created. No table data imported or seeded.',
    );
  } else if (action === 'inspection-access') {
    await db.query('BEGIN');
    await db.query('GRANT USAGE ON SCHEMA public, app_private, inspection TO xelen_inspector');
    await db.query('GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA app_private TO xelen_inspector');
    await db.query(
      'GRANT SELECT (id,email,status,"emailVerifiedAt","createdAt","updatedAt") ON public."User" TO xelen_inspector',
    );
    await db.query(
      'GRANT SELECT ON public."Merchant", public."MerchantMembership", public."Role", public."Permission", public."RolePermission", public."UserRole", public."AuditLog" TO xelen_inspector',
    );
    await db.query(
      'GRANT SELECT (id,"userId","mfaKind","authenticatedAt","expiresAt","revokedAt","createdAt","updatedAt") ON public."Session" TO xelen_inspector',
    );
    await db.query('GRANT SELECT ON ALL TABLES IN SCHEMA inspection TO xelen_inspector');
    await db.query('COMMIT');
    console.log('Read-only inspection views granted. Existing RLS policies remain unchanged.');
  } else {
    const roles = await db.query(
      "SELECT rolname,rolsuper,rolcreatedb,rolcreaterole,rolreplication,rolbypassrls FROM pg_roles WHERE rolname IN ('xelen_app','xelen_inspector') ORDER BY rolname",
    );
    if (
      roles.rowCount !== 2 ||
      roles.rows.some(
        (role) =>
          role.rolsuper ||
          role.rolcreatedb ||
          role.rolcreaterole ||
          role.rolreplication ||
          role.rolbypassrls,
      )
    )
      throw new Error('Restricted role verification failed.');
    const members = await db.query(
      "SELECT member.rolname, parent.rolname AS parent FROM pg_auth_members m JOIN pg_roles member ON member.oid=m.member JOIN pg_roles parent ON parent.oid=m.roleid WHERE member.rolname IN ('xelen_app','xelen_inspector')",
    );
    if (members.rowCount)
      throw new Error('Runtime/inspection roles must not inherit privileged roles.');
    const tables = await db.query(
      "SELECT relname,relrowsecurity,relforcerowsecurity FROM pg_class WHERE relnamespace='public'::regnamespace AND relname IN ('Merchant','BusinessProfile','MerchantMembership','AuditLog')",
    );
    if (
      tables.rowCount !== 4 ||
      tables.rows.some((table) => !table.relrowsecurity || !table.relforcerowsecurity)
    )
      throw new Error('Required FORCE RLS settings are missing.');
    const migrations = await db.query(
      'SELECT migration_name, finished_at IS NOT NULL AS finished, rolled_back_at IS NOT NULL AS rolled_back FROM public._prisma_migrations ORDER BY migration_name',
    );
    if (migrations.rows.some((migration) => !migration.finished || migration.rolled_back))
      throw new Error('Incomplete migration history.');
    const client = new pg.Client({
      connectionString: values.DATABASE_URL,
      connectionTimeoutMillis: 20000,
      enableChannelBinding: true,
    });
    try {
      await client.connect();
      const visible = await client.query('SELECT count(*)::int AS count FROM public."Merchant"');
      if (visible.rows[0].count !== 0)
        throw new Error('Runtime role sees tenant records without context.');
      const grants = await client.query(
        `SELECT has_table_privilege(current_user,'public."AuditLog"','UPDATE') AS audit_update, has_table_privilege(current_user,'public."UserRole"','INSERT') AS role_assign, has_schema_privilege(current_user,'public','CREATE') AS ddl`,
      );
      if (Object.values(grants.rows[0]).some(Boolean))
        throw new Error('Runtime has excessive privileges.');
    } finally {
      await client.end();
    }
    const readOnly = new pg.Client({
      connectionString: values.READONLY_DATABASE_URL,
      connectionTimeoutMillis: 20000,
      enableChannelBinding: true,
    });
    try {
      await readOnly.connect();
      await readOnly.query('SELECT id,email,status FROM inspection.users LIMIT 1');
      const safe = await readOnly.query(
        `SELECT has_column_privilege(current_user,'public."User"','passwordHash','SELECT') AS password_hash, has_table_privilege(current_user,'public."RefreshToken"','SELECT') AS refresh_tokens, has_table_privilege(current_user,'public."User"','UPDATE') AS user_update`,
      );
      if (Object.values(safe.rows[0]).some(Boolean))
        throw new Error('Inspection account exposes credentials or allows writes.');
    } finally {
      await readOnly.end();
    }
    console.log(
      JSON.stringify({
        roles: roles.rows,
        forcedRls: tables.rows,
        migrations: migrations.rows,
        runtimeDdlRoleAuditWritesDenied: true,
        inspectorCredentialsAndWritesDenied: true,
        verificationId: randomUUID(),
      }),
    );
  }
} catch (error) {
  await db.query('ROLLBACK').catch(() => undefined);
  console.error(
    'Neon database operation failed:',
    error.code ?? error.name,
    sanitize(error.message),
  );
  process.exitCode = 1;
} finally {
  await db.end();
}
