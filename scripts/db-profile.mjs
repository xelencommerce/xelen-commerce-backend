import { spawn } from 'node:child_process';
import { readFileSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse } from 'dotenv';
import { migrationEnvironment } from './migration-ipv4.mjs';

export function selectProfile(profile, inherited = process.env) {
  const files = { local: '.env', staging: '.env.neon.staging', production: '.env.neon.production' };
  const filename = files[profile];
  if (!filename) throw new Error('Choose local, staging or production.');
  const path = resolve(filename);
  if (!existsSync(path))
    throw new Error(
      `${filename} is missing. Configure this profile first; no fallback is permitted.`,
    );
  const values = parse(readFileSync(path));
  if ((values.DATABASE_ENVIRONMENT ?? 'local') !== profile)
    throw new Error('Database environment does not match the selected profile.');
  const database = new URL(values.DATABASE_URL ?? '');
  const local = ['localhost', '127.0.0.1', '[::1]', 'postgres'].includes(database.hostname);
  if ((profile === 'local') !== local)
    throw new Error('Database host does not match the selected profile.');
  if (profile !== 'local') {
    if (database.searchParams.get('sslmode') !== 'verify-full')
      throw new Error('Cloud profiles require verified TLS.');
    if (
      values.NEON_PROJECT_ID !== 'tiny-unit-42456338' ||
      values.NEON_BRANCH_NAME !== profile ||
      !values.NEON_BRANCH_ID?.startsWith('br-')
    )
      throw new Error('Neon project/branch metadata does not match this profile.');
    const targets = JSON.parse(
      readFileSync(new URL('../neon-targets.json', import.meta.url), 'utf8'),
    );
    const target = targets.branches[profile];
    if (
      values.NEON_PROJECT_ID !== targets.projectId ||
      values.NEON_BRANCH_ID !== target.id ||
      database.hostname.replace('-pooler.', '.') !== target.host ||
      database.pathname !== `/${targets.database}`
    )
      throw new Error('Database endpoint does not match the verified Neon branch registry.');
    if (profile === 'production' && values.NODE_ENV !== 'production')
      throw new Error('The production profile must use NODE_ENV=production.');
  }
  const env = { ...values, ...inherited, DOTENV_CONFIG_PATH: path };
  // Shell database variables may never silently redirect an explicitly selected profile.
  for (const key of [
    'DATABASE_URL',
    'MIGRATION_DATABASE_URL',
    'READONLY_DATABASE_URL',
    'DATABASE_ENVIRONMENT',
    'NEON_PROJECT_ID',
    'NEON_BRANCH_ID',
    'NEON_BRANCH_NAME',
  ])
    env[key] = values[key] ?? '';
  return { env, values, profile };
}

export function runProfile(profile, action) {
  const selected = selectProfile(profile);
  let env = selected.env;
  const runtime = ['start', 'dev'].includes(action);
  if (runtime) {
    env.MIGRATION_DATABASE_URL = '';
    env.READONLY_DATABASE_URL = '';
  }
  let args;
  if (action === 'start') args = ['dist/src/main.js'];
  else if (action === 'dev' && profile !== 'production') args = ['scripts/dev.mjs'];
  else if (action === 'status' || action === 'migrate') {
    const migration = new URL(env.MIGRATION_DATABASE_URL || '');
    const app = new URL(env.DATABASE_URL);
    if (
      migration.hostname.includes('-pooler.') ||
      migration.pathname !== app.pathname ||
      migration.hostname.replace('-pooler.', '.') !== app.hostname.replace('-pooler.', '.')
    )
      throw new Error('Migration connection must be direct and target the same branch/database.');
    env = migrationEnvironment(env);
    args = [
      'node_modules/prisma/build/index.js',
      'migrate',
      action === 'status' ? 'status' : 'deploy',
    ];
  } else if (action === 'studio' && profile !== 'production') {
    // Studio receives no credentials in its argv. Cloud inspection uses only the read-only role.
    const url = profile === 'local' ? env.MIGRATION_DATABASE_URL : env.READONLY_DATABASE_URL;
    if (!url) throw new Error('Configure the dedicated read-only connection first.');
    env.MIGRATION_DATABASE_URL = url;
    env.DATABASE_URL = url;
    args = [
      'node_modules/prisma/build/index.js',
      'studio',
      '--port',
      env.STUDIO_PORT || '5555',
      '--browser',
      'none',
    ];
  } else
    throw new Error(
      'Supported actions: start, dev, status, migrate, studio. Production dev/Studio are disabled.',
    );
  const child = spawn(process.execPath, args, { stdio: 'inherit', env });
  const stop = (signal) => child.kill(signal);
  process.on('SIGINT', stop);
  process.on('SIGTERM', stop);
  child.on('error', () => {
    console.error('Profile command could not start.');
    process.exitCode = 1;
  });
  child.on('exit', (code, signal) => {
    process.exitCode = code ?? (signal === 'SIGTERM' || signal === 'SIGINT' ? 0 : 1);
    process.removeListener('SIGINT', stop);
    process.removeListener('SIGTERM', stop);
  });
  return child;
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    runProfile(process.argv[2], process.argv[3]);
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
