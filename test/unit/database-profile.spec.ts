import { spawnSync } from 'node:child_process';
import { mkdtempSync, writeFileSync, rmSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
const runner = resolve('scripts/db-profile.mjs');
const moduleUrl = pathToFileURL(runner).href;
let root: string;
const write = (name: string, values: Record<string, string>) =>
  writeFileSync(
    join(root, name),
    Object.entries(values)
      .map(([key, value]) => `${key}=${value}`)
      .join('\n'),
    { mode: 0o600 },
  );
const staging = {
  DATABASE_ENVIRONMENT: 'staging',
  DATABASE_URL:
    'postgresql://xelen_app:example@ep-restless-art-bb10fxsz-pooler.c-15.us-east-1.aws.neon.tech/neondb?sslmode=verify-full',
  MIGRATION_DATABASE_URL:
    'postgresql://operator:example@ep-restless-art-bb10fxsz.c-15.us-east-1.aws.neon.tech/neondb?sslmode=verify-full',
  NEON_PROJECT_ID: 'tiny-unit-42456338',
  NEON_BRANCH_ID: 'br-damp-feather-bbmimeif',
  NEON_BRANCH_NAME: 'staging',
};
const invoke = (code: string, env: NodeJS.ProcessEnv = {}) =>
  spawnSync(
    process.execPath,
    [
      '--input-type=module',
      '-e',
      `import { selectProfile, runProfile } from ${JSON.stringify(moduleUrl)}; ${code}`,
    ],
    { cwd: root, env: { ...process.env, ...env }, encoding: 'utf8' },
  );
beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'xelen-profile-'));
  write('.env', { DATABASE_URL: 'postgresql://local:example@127.0.0.1:55432/xelen_dev' });
});
afterEach(() => rmSync(root, { recursive: true, force: true }));
test('does not fall back to local when the selected cloud file is missing', () => {
  const result = invoke("selectProfile('staging')");
  expect(result.status).not.toBe(0);
  expect(result.stderr).toContain('no fallback');
});
test('selects the cloud database despite inherited shell database variables', () => {
  write('.env.neon.staging', staging);
  const result = invoke(
    "console.log(new URL(selectProfile('staging').env.DATABASE_URL).hostname)",
    { DATABASE_URL: 'postgresql://wrong:example@wrong.example.test/production' },
  );
  expect(result.status).toBe(0);
  expect(result.stdout.trim()).toBe('ep-restless-art-bb10fxsz-pooler.c-15.us-east-1.aws.neon.tech');
});
test('rejects a production branch mislabeled as staging', () => {
  write('.env.neon.staging', { ...staging, NEON_BRANCH_NAME: 'production' });
  expect(invoke("selectProfile('staging')").status).not.toBe(0);
});
test('rejects unverified cloud transport', () => {
  write('.env.neon.staging', {
    ...staging,
    DATABASE_URL: staging.DATABASE_URL.replace('verify-full', 'require'),
  });
  expect(invoke("selectProfile('staging')").status).not.toBe(0);
});
test('does not pass migration credentials to the running application', () => {
  write('.env.neon.staging', staging);
  mkdirSync(join(root, 'dist/src'), { recursive: true });
  writeFileSync(
    join(root, 'dist/src/main.js'),
    'console.log(JSON.stringify({migration:process.env.MIGRATION_DATABASE_URL, inspection:process.env.READONLY_DATABASE_URL}));',
  );
  const result = invoke("runProfile('staging','start')");
  expect(result.status).toBe(0);
  expect(JSON.parse(result.stdout)).toEqual({ migration: '', inspection: '' });
});
test('disables development mode and Studio for the production profile', () => {
  write('.env.neon.production', {
    ...staging,
    NODE_ENV: 'production',
    DATABASE_ENVIRONMENT: 'production',
    NEON_BRANCH_NAME: 'production',
    NEON_BRANCH_ID: 'br-silent-forest-bb2ys6pu',
    DATABASE_URL: staging.DATABASE_URL.replace(
      'ep-restless-art-bb10fxsz',
      'ep-summer-sky-bbudhww5',
    ),
  });
  expect(invoke("runProfile('production','dev')").status).not.toBe(0);
  expect(invoke("runProfile('production','studio')").status).not.toBe(0);
});

test('rejects a production endpoint hidden behind staging metadata', () => {
  write('.env.neon.staging', {
    ...staging,
    DATABASE_URL: staging.DATABASE_URL.replace(
      'ep-restless-art-bb10fxsz',
      'ep-summer-sky-bbudhww5',
    ),
  });
  const result = invoke("selectProfile('staging')");
  expect(result.status).not.toBe(0);
  expect(result.stderr).toContain('verified Neon branch registry');
});
