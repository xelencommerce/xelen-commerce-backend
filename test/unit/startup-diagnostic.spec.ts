import { StartupFailure } from '../../src/common/exceptions/startup-failure.js';
import { parseEnvironment } from '../../src/config/environment.js';
import { startupDiagnostic } from '../../src/infrastructure/logging/startup-diagnostic.js';

describe('Safe deployment startup diagnostics', () => {
  test('recognizes the actual Prisma adapter shape after original socket and TLS codes are discarded', () => {
    for (const [kind, code] of [
      ['DatabaseNotReachable', 'DATABASE_UNREACHABLE'],
      ['TlsConnectionError', 'DEPENDENCY_TLS_FAILED'],
      ['AuthenticationFailed', 'DATABASE_AUTH_FAILED'],
    ]) {
      const error = {
        code: 'P2010',
        meta: {
          driverAdapterError: {
            cause: { kind, host: 'sensitive-host', reason: 'sensitive-password' },
          },
        },
      };
      const diagnostic = startupDiagnostic(
        new StartupFailure('DATABASE_CHECK_FAILED', 'database-role-check', error),
        'application-init',
      );
      expect(diagnostic).toMatchObject({ code, causeCode: kind });
      expect(JSON.stringify(diagnostic)).not.toContain('sensitive-');
    }
  });
  test('names the exact deployed security fields instead of suggesting a weaker NODE_ENV', () => {
    let error: unknown;
    try {
      parseEnvironment({
        NODE_ENV: 'staging',
        DATABASE_ENVIRONMENT: 'staging',
        DATABASE_URL: 'postgresql://user:private@db.example.test/xelen?sslmode=verify-full',
        JWT_ACCESS_SECRET: 'a'.repeat(64),
        JWT_REFRESH_SECRET: 'b'.repeat(64),
        TOKEN_HASH_SECRET: 'c'.repeat(64),
        MFA_ENCRYPTION_KEY: Buffer.alloc(32).toString('base64'),
      });
    } catch (failure) {
      error = failure;
    }
    expect(startupDiagnostic(error, 'configuration').fields).toEqual(
      expect.arrayContaining(['DOCS_ENABLED', 'EMAIL_PROVIDER', 'FRONTEND_URL']),
    );
  });
  test('reports the exact role and tenant-policy startup failures without weakening the checks', () => {
    for (const code of ['DATABASE_ROLE_UNSAFE', 'DATABASE_RLS_REQUIRED'] as const) {
      const error = new StartupFailure(code, 'database-role-check');
      expect(startupDiagnostic(error, 'application-init')).toMatchObject({
        code,
        event: 'startup_failed',
        phase: 'database-role-check',
      });
    }
  });
  test.each([
    ['28P01', 'DATABASE_AUTH_FAILED'],
    ['42501', 'DATABASE_PERMISSION_DENIED'],
    ['42P01', 'DATABASE_SCHEMA_MISSING'],
    ['ENOTFOUND', 'DEPENDENCY_DNS_FAILED'],
    ['ERR_TLS_CERT_ALTNAME_INVALID', 'DEPENDENCY_TLS_FAILED'],
    ['EADDRINUSE', 'HTTP_PORT_IN_USE'],
  ])('recognizes a nested %s without serializing its raw message or metadata', (code, expected) => {
    const secret = 'private-password-and-reset-token';
    const cause = {
      code: 'P2010',
      message: secret,
      meta: {
        driverAdapterError: {
          cause: {
            originalCode: code,
            originalMessage: `postgresql://user:${secret}@private.example/db`,
          },
        },
      },
    };
    const diagnostic = startupDiagnostic(
      new StartupFailure('DATABASE_CHECK_FAILED', 'database-role-check', cause),
      'application-init',
    );
    expect(diagnostic).toMatchObject({ code: expected, causeCode: code });
    expect(JSON.stringify(diagnostic)).not.toContain(secret);
    expect(JSON.stringify(diagnostic)).not.toContain('private.example');
  });
  test('reports invalid variable names without printing a malformed database URL', () => {
    let failure: unknown;
    try {
      parseEnvironment({
        DATABASE_URL: 'postgresql://private:do-not-log@/invalid',
        JWT_ACCESS_SECRET: 'a'.repeat(64),
        JWT_REFRESH_SECRET: 'b'.repeat(64),
        TOKEN_HASH_SECRET: 'c'.repeat(64),
        MFA_ENCRYPTION_KEY: Buffer.alloc(32).toString('base64'),
      });
    } catch (error) {
      failure = error;
    }
    const diagnostic = startupDiagnostic(failure, 'configuration');
    expect(diagnostic).toMatchObject({ code: 'CONFIGURATION_INVALID', fields: ['DATABASE_URL'] });
    expect(JSON.stringify(diagnostic)).not.toContain('do-not-log');
  });
  test('does not serialize arbitrary errors, custom codes, stacks, cyclic causes or hostile getters', () => {
    const secret = 'unknown-sensitive-diagnostic-value';
    const error: { message: string; code: string; cause?: unknown } = {
      message: secret,
      code: secret,
    };
    error.cause = error;
    for (const value of [
      error,
      new Error(secret),
      {
        get code() {
          throw new Error(secret);
        },
      },
    ]) {
      const diagnostic = startupDiagnostic(value, 'application-init');
      expect(diagnostic.code).toBe('APPLICATION_INITIALIZATION_FAILED');
      expect(JSON.stringify(diagnostic)).not.toContain(secret);
    }
  });
});
