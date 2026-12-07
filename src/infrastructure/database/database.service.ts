import { Injectable, type OnModuleInit, type OnModuleDestroy } from '@nestjs/common';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient, Prisma } from '../../generated/prisma/client.js';
import { Configuration } from '../../config/environment.js';
import { ApiError } from '../../common/exceptions/api-error.js';
import type { AuthenticatedUser } from '../../types/auth.js';
import { StartupFailure, type StartupPhase } from '../../common/exceptions/startup-failure.js';
export type Transaction = Prisma.TransactionClient;
@Injectable()
export class DatabaseService extends PrismaClient implements OnModuleInit, OnModuleDestroy {
  constructor(config: Configuration) {
    super({
      adapter: new PrismaPg({
        connectionString: config.values.DATABASE_URL,
        max: config.values.DB_POOL_MAX,
        connectionTimeoutMillis: config.values.DB_CONNECT_TIMEOUT_MS,
        idleTimeoutMillis: 30000,
        enableChannelBinding: true,
        // Prisma's pg adapter requires UTC sessions for offset-safe timestamptz bindings/reads.
        options: '-c TimeZone=UTC',
      }),
    });
  }
  async onModuleInit() {
    let phase: StartupPhase = 'database-connect';
    try {
      await this.$connect();
      phase = 'database-role-check';
      const roles = await this.$queryRaw<{ unsafe: boolean }[]>`WITH RECURSIVE reachable_roles AS (
        SELECT oid FROM pg_roles WHERE rolname = current_user
        UNION
        SELECT membership.roleid FROM pg_auth_members membership JOIN reachable_roles ON membership.member = reachable_roles.oid
      ) SELECT bool_or(role.rolsuper OR role.rolbypassrls OR role.rolcreaterole OR role.rolcreatedb OR role.rolreplication OR role.rolname = 'neon_superuser') AS unsafe
      FROM pg_roles role JOIN reachable_roles ON role.oid = reachable_roles.oid`;
      const owned = await this.$queryRaw<
        { count: bigint }[]
      >`SELECT count(*) FROM pg_tables WHERE schemaname IN ('public', 'app_private') AND pg_has_role(current_user, tableowner, 'MEMBER')`;
      if (!roles[0] || roles[0].unsafe || Number(owned[0]?.count) > 0)
        throw new StartupFailure('DATABASE_ROLE_UNSAFE', phase);
      phase = 'database-rls-check';
      const policies = await this.$queryRaw<
        { count: bigint }[]
      >`SELECT count(*) FROM pg_class WHERE relnamespace = 'public'::regnamespace AND relname IN ('Merchant', 'MerchantMembership', 'BusinessProfile', 'AuditLog') AND relrowsecurity AND relforcerowsecurity`;
      if (Number(policies[0]?.count) !== 4)
        throw new StartupFailure('DATABASE_RLS_REQUIRED', phase);
    } catch (error) {
      if (error instanceof StartupFailure) throw error;
      throw new StartupFailure(
        phase === 'database-connect' ? 'DATABASE_CONNECTION_FAILED' : 'DATABASE_CHECK_FAILED',
        phase,
        error,
      );
    }
  }
  async onModuleDestroy() {
    await this.$disconnect();
  }
  actor<T>(userId: string, work: (tx: Transaction) => Promise<T>): Promise<T> {
    return this.context(userId, null, false, work);
  }
  /** Consistent per-user lock order for password, MFA, refresh and revocation transitions. */
  auth<T>(userId: string, work: (tx: Transaction) => Promise<T>): Promise<T> {
    return this.actor(userId, async (tx) => {
      await tx.$queryRaw`SELECT id FROM "User" WHERE id = ${userId}::uuid FOR UPDATE`;
      return work(tx);
    });
  }
  tenant<T>(userId: string, tenantId: string, work: (tx: Transaction) => Promise<T>): Promise<T> {
    return this.context(userId, tenantId, false, work);
  }
  private context<T>(
    userId: string,
    tenantId: string | null,
    platform: boolean,
    work: (tx: Transaction) => Promise<T>,
  ): Promise<T> {
    return this.$transaction(
      async (tx) => {
        await tx.$executeRaw`SELECT set_config('app.actor_id', ${userId}, true), set_config('app.tenant_id', ${tenantId ?? ''}, true), set_config('app.platform_access', ${platform ? 'true' : 'false'}, true)`;
        return work(tx);
      },
      { maxWait: 5000, timeout: 15000 },
    );
  }
  async platform<T>(
    principal: AuthenticatedUser,
    action: string,
    requestId: string,
    work: (tx: Transaction) => Promise<T>,
  ): Promise<T> {
    return this.context(principal.userId, null, true, async (tx) => {
      await tx.$queryRaw`SELECT id FROM "User" WHERE id = ${principal.userId}::uuid FOR UPDATE`;
      const session = await tx.session.findFirst({
        where: {
          id: principal.sessionId,
          userId: principal.userId,
          mfaKind: 'TOTP',
          revokedAt: null,
          expiresAt: { gt: new Date() },
          user: { status: 'ACTIVE', emailVerifiedAt: { not: null } },
        },
      });
      const role = await tx.userRole.findFirst({
        where: {
          userId: principal.userId,
          role: {
            name: 'SUPER_ADMIN',
            scope: 'PLATFORM',
            permissions: { some: { permission: { key: 'platform.dashboard.read' } } },
          },
        },
      });
      if (!session || !role || principal.mfaKind !== 'TOTP')
        throw new ApiError(
          403,
          'FORBIDDEN',
          'Super Admin access requires an authorized TOTP session.',
        );
      await tx.auditLog.create({ data: { actorId: principal.userId, action, requestId } });
      return work(tx);
    });
  }
}
