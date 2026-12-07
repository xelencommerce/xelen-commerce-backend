import { StartupFailure, type StartupPhase } from '../../common/exceptions/startup-failure.js';
import { EnvironmentValidationError } from '../../config/environment.js';

const causes: Record<string, { code: string; message: string }> = {
  '28P01': {
    code: 'DATABASE_AUTH_FAILED',
    message:
      'Database authentication failed. Check the application role password in Render DATABASE_URL.',
  },
  '28000': {
    code: 'DATABASE_AUTH_FAILED',
    message: 'Database login was rejected. Check the runtime role and database access settings.',
  },
  P1000: {
    code: 'DATABASE_AUTH_FAILED',
    message: 'Database authentication failed. Check the application role credentials.',
  },
  '42501': {
    code: 'DATABASE_PERMISSION_DENIED',
    message:
      'The application role lacks required database access. Review its existing grants without granting owner or BYPASSRLS privileges.',
  },
  P1010: {
    code: 'DATABASE_PERMISSION_DENIED',
    message: 'The application role cannot access the selected database.',
  },
  '3D000': {
    code: 'DATABASE_NOT_FOUND',
    message:
      'The configured database does not exist. Check the database selected in the Neon staging connection.',
  },
  '42P01': {
    code: 'DATABASE_SCHEMA_MISSING',
    message:
      'A required table is unavailable. Review migration status on the selected branch before applying any migration.',
  },
  '42703': {
    code: 'DATABASE_SCHEMA_MISSING',
    message:
      'A required column is unavailable. Review migration status on the selected branch before applying any migration.',
  },
  P2021: {
    code: 'DATABASE_SCHEMA_MISSING',
    message: 'A required table is unavailable. Review migration status on the selected branch.',
  },
  P2022: {
    code: 'DATABASE_SCHEMA_MISSING',
    message: 'A required column is unavailable. Review migration status on the selected branch.',
  },
  '53300': {
    code: 'DATABASE_CONNECTION_LIMIT',
    message:
      'The database connection limit was reached. Review connection pooling and DB_POOL_MAX.',
  },
  P1001: {
    code: 'DATABASE_UNREACHABLE',
    message:
      'The database endpoint is unreachable. Check the selected Neon endpoint and network access.',
  },
  P1002: {
    code: 'DATABASE_TIMEOUT',
    message:
      'The database connection timed out. Check endpoint availability and DB_CONNECT_TIMEOUT_MS.',
  },
  '57014': {
    code: 'DATABASE_TIMEOUT',
    message: 'A database startup query timed out or was cancelled.',
  },
  ENOTFOUND: {
    code: 'DEPENDENCY_DNS_FAILED',
    message: 'A configured dependency hostname could not be resolved.',
  },
  EAI_AGAIN: {
    code: 'DEPENDENCY_DNS_FAILED',
    message: 'Dependency DNS resolution failed temporarily.',
  },
  ECONNREFUSED: {
    code: 'DEPENDENCY_CONNECTION_REFUSED',
    message:
      'A configured dependency refused the connection. Check its host, port and availability.',
  },
  ETIMEDOUT: {
    code: 'DEPENDENCY_CONNECTION_TIMEOUT',
    message: 'A configured dependency connection timed out.',
  },
  EHOSTUNREACH: {
    code: 'DEPENDENCY_UNREACHABLE',
    message: 'A configured dependency is unreachable from the deployment network.',
  },
  CERT_HAS_EXPIRED: {
    code: 'DEPENDENCY_TLS_FAILED',
    message:
      'A dependency TLS certificate has expired. Retain certificate verification and correct the certificate or endpoint.',
  },
  DEPTH_ZERO_SELF_SIGNED_CERT: {
    code: 'DEPENDENCY_TLS_FAILED',
    message:
      'A dependency TLS certificate is not trusted. Configure the correct trusted CA; do not disable verification.',
  },
  SELF_SIGNED_CERT_IN_CHAIN: {
    code: 'DEPENDENCY_TLS_FAILED',
    message: 'A dependency TLS certificate chain is not trusted. Verify its CA configuration.',
  },
  UNABLE_TO_VERIFY_LEAF_SIGNATURE: {
    code: 'DEPENDENCY_TLS_FAILED',
    message:
      'A dependency TLS certificate chain cannot be verified. Check the trusted CA configuration.',
  },
  UNABLE_TO_GET_ISSUER_CERT_LOCALLY: {
    code: 'DEPENDENCY_TLS_FAILED',
    message: 'A dependency certificate issuer is not trusted. Check the container CA certificates.',
  },
  ERR_TLS_CERT_ALTNAME_INVALID: {
    code: 'DEPENDENCY_TLS_FAILED',
    message:
      'The dependency hostname does not match its TLS certificate. Use the original verified cloud hostname.',
  },
  EADDRINUSE: { code: 'HTTP_PORT_IN_USE', message: 'The configured HTTP port is already in use.' },
  EACCES: {
    code: 'HTTP_BIND_DENIED',
    message: 'The process cannot bind the configured HTTP address or port.',
  },
  ERR_DLOPEN_FAILED: {
    code: 'NATIVE_DEPENDENCY_FAILED',
    message:
      'A native runtime dependency could not load. Check the container architecture and required system libraries.',
  },
};

// Prisma's pg adapter converts some socket/TLS errors into a kind and drops their original code.
const adapterCauses: Record<string, { code: string; message: string }> = {
  DatabaseNotReachable: causes.P1001!,
  DatabaseDoesNotExist: causes['3D000']!,
  DatabaseAccessDenied: causes['42501']!,
  AuthenticationFailed: causes.P1000!,
  TableDoesNotExist: causes['42P01']!,
  ColumnNotFound: causes['42703']!,
  TooManyConnections: causes['53300']!,
  SocketTimeout: causes.P1002!,
  TlsConnectionError: causes.UNABLE_TO_VERIFY_LEAF_SIGNATURE!,
  ConnectionClosed: {
    code: 'DATABASE_CONNECTION_CLOSED',
    message:
      'The database connection closed during startup. Check endpoint availability and connection pooling.',
  },
};

function causeCodes(error: unknown, seen = new Set<unknown>(), depth = 0): string[] {
  if (!error || typeof error !== 'object' || seen.has(error) || depth > 5) return [];
  seen.add(error);
  const value = error as Record<string, unknown>;
  try {
    return [value.code, value.errorCode, value.originalCode]
      .filter((code): code is string => typeof code === 'string' && Object.hasOwn(causes, code))
      .concat(
        typeof value.kind === 'string' && Object.hasOwn(adapterCauses, value.kind)
          ? [value.kind]
          : [],
      )
      .concat(
        ['cause', 'meta', 'driverAdapterError'].flatMap((key) =>
          causeCodes(value[key], seen, depth + 1),
        ),
      );
  } catch {
    return [];
  }
}

export function startupDiagnostic(error: unknown, phase: StartupPhase) {
  const causeCode = causeCodes(error)[0];
  const reason = causeCode ? (causes[causeCode] ?? adapterCauses[causeCode]) : undefined;
  const configuration = error instanceof EnvironmentValidationError;
  return {
    level: 'fatal',
    event: 'startup_failed',
    phase: error instanceof StartupFailure ? error.phase : phase,
    code: configuration
      ? 'CONFIGURATION_INVALID'
      : error instanceof StartupFailure &&
          ['DATABASE_ROLE_UNSAFE', 'DATABASE_RLS_REQUIRED'].includes(error.code)
        ? error.code
        : (reason?.code ??
          (error instanceof StartupFailure
            ? error.code
            : phase === 'http-listen'
              ? 'HTTP_LISTEN_FAILED'
              : 'APPLICATION_INITIALIZATION_FAILED')),
    message: configuration
      ? 'Invalid environment. Check the listed variable names and the deployment configuration guide.'
      : (reason?.message ??
        (error instanceof StartupFailure
          ? error.message
          : 'Backend startup failed. Review deployment configuration and dependency availability.')),
    ...(configuration ? { fields: error.fields } : {}),
    ...(causeCode ? { causeCode } : {}),
  };
}
