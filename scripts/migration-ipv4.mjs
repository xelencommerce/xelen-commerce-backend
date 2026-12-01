import { createHash } from 'node:crypto';
import { readFileSync, mkdirSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { execFileSync } from 'node:child_process';

/** Opt-in macOS migration tooling only; keeps Neon hostname and certificate verification intact. */
export function migrationEnvironment(env) {
  if (env.NEON_MIGRATION_IPV4_ONLY !== '1') return env;
  if (process.platform !== 'darwin') return env;
  if (!new URL(env.MIGRATION_DATABASE_URL).hostname.endsWith('.neon.tech'))
    throw new Error('The optional migration resolver is restricted to Neon endpoints.');
  const source = resolve('scripts/neon-ipv4.c');
  const hash = createHash('sha256').update(readFileSync(source)).digest('hex').slice(0, 12);
  const directory = resolve('.local/neon');
  mkdirSync(directory, { recursive: true, mode: 0o700 });
  const library = resolve(directory, `neon-ipv4-${hash}.dylib`);
  if (!existsSync(library)) {
    try {
      execFileSync('clang', ['-dynamiclib', '-o', library, source], { stdio: 'pipe' });
    } catch {
      throw new Error(
        'The opt-in macOS IPv4 resolver requires existing Apple command-line tools. Use an IPv4-capable migration runner otherwise.',
      );
    }
  }
  return { ...env, DYLD_INSERT_LIBRARIES: library };
}
