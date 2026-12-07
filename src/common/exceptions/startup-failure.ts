const messages = {
  DATABASE_CONNECTION_FAILED:
    'Database connection failed. Check the runtime DATABASE_URL, network reachability and TLS settings.',
  DATABASE_CHECK_FAILED:
    'Database startup checks failed. Check the application role permissions and the selected database.',
  DATABASE_ROLE_UNSAFE:
    'Unsafe database role: use a non-owner, non-superuser, NOBYPASSRLS application role.',
  DATABASE_RLS_REQUIRED: 'Required tenant RLS migrations have not been applied.',
  REDIS_CONNECTION_FAILED:
    'Configured Redis could not connect. Correct REDIS_URL or leave it empty when Redis is unused.',
} as const;
export type StartupFailureCode = keyof typeof messages;
export type StartupPhase =
  | 'configuration'
  | 'application-create'
  | 'application-init'
  | 'database-connect'
  | 'database-role-check'
  | 'database-rls-check'
  | 'redis-connect'
  | 'http-listen';

/** Only fixed messages are suitable for deployment logs; the original cause stays private. */
export class StartupFailure extends Error {
  constructor(
    readonly code: StartupFailureCode,
    readonly phase: StartupPhase,
    cause?: unknown,
  ) {
    super(messages[code], { cause });
    this.name = 'StartupFailure';
  }
}
