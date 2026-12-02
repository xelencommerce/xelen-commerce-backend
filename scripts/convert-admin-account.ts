import { randomUUID } from 'node:crypto';
import type pg from 'pg';

/** Explicit operator action, never called by the HTTP application or public registration. */
export async function convertMerchantToSuperAdmin(
  client: pg.Client,
  email: string,
  expectedUserId: string,
) {
  if (
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
    email !== email.trim().toLowerCase() ||
    !/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(expectedUserId)
  )
    throw new Error('Supply the reviewed email and expected account UUID.');
  await client.query('BEGIN');
  try {
    await client.query("SET LOCAL lock_timeout = '5s'");
    await client.query("SET LOCAL statement_timeout = '15s'");
    const account = await client.query<{ id: string; status: string; verified: boolean }>(
      'SELECT id,status,"emailVerifiedAt" IS NOT NULL AS verified FROM "User" WHERE email=$1 FOR UPDATE',
      [email],
    );
    const user = account.rows[0];
    if (!user || user.id !== expectedUserId || user.status !== 'ACTIVE' || !user.verified)
      throw new Error('The reviewed active, email-verified account must match exactly.');
    const role = await client.query<{ id: string; scope: string; dashboard: boolean }>(
      `SELECT r.id,r.scope,EXISTS (
        SELECT 1 FROM "RolePermission" rp JOIN "Permission" p ON p.id=rp."permissionId"
        WHERE rp."roleId"=r.id AND p.key='platform.dashboard.read'
      ) AS dashboard FROM "Role" r WHERE r.name='SUPER_ADMIN'`,
    );
    const admin = role.rows[0];
    if (!admin || admin.scope !== 'PLATFORM' || !admin.dashboard)
      throw new Error('The configured Super Admin role and dashboard permission are required.');
    const methods = await client.query(
      'SELECT id FROM "MfaMethod" WHERE "userId"=$1 AND kind=\'TOTP\' AND "secretCipher" IS NOT NULL FOR SHARE',
      [user.id],
    );
    if (!methods.rowCount) throw new Error('An existing confirmed authenticator is required.');
    const assigned = await client.query<{ roleId: string }>(
      'SELECT "roleId" FROM "UserRole" WHERE "userId"=$1 FOR UPDATE',
      [user.id],
    );
    if (assigned.rows.some((item) => item.roleId !== admin.id))
      throw new Error('Other platform assignments require a separate review.');
    const memberships = await client.query<{ id: string; tenantId: string }>(
      'SELECT id,"tenantId" FROM "MerchantMembership" WHERE "userId"=$1 AND status=\'ACTIVE\' ORDER BY id FOR UPDATE',
      [user.id],
    );
    if (assigned.rowCount && !memberships.rowCount) {
      await client.query('COMMIT');
      return { status: 'ALREADY_SUPER_ADMIN', revokedMemberships: 0, revokedSessions: 0 };
    }
    const requestId = `operator-convert-${randomUUID()}`;
    for (const membership of memberships.rows) {
      await client.query(
        'UPDATE "MerchantMembership" SET status=\'REVOKED\',"updatedAt"=now() WHERE id=$1 AND "userId"=$2',
        [membership.id, user.id],
      );
      await client.query(
        'INSERT INTO "AuditLog" (id,"tenantId",action,"entityId","requestId") VALUES ($1,$2,$3,$4,$5)',
        [
          randomUUID(),
          membership.tenantId,
          'MERCHANT_MEMBERSHIP_REVOKED_BY_OPERATOR',
          membership.id,
          requestId,
        ],
      );
    }
    await client.query(
      'INSERT INTO "UserRole" ("userId","roleId") VALUES ($1,$2) ON CONFLICT DO NOTHING',
      [user.id, admin.id],
    );
    const sessions = await client.query(
      'UPDATE "Session" SET "revokedAt"=now(),"updatedAt"=now() WHERE "userId"=$1 AND "revokedAt" IS NULL',
      [user.id],
    );
    await client.query(
      'UPDATE "MfaChallenge" SET "consumedAt"=now() WHERE "userId"=$1 AND "consumedAt" IS NULL',
      [user.id],
    );
    await client.query(
      'UPDATE "UserToken" SET "usedAt"=now() WHERE "userId"=$1 AND "usedAt" IS NULL',
      [user.id],
    );
    await client.query(
      'UPDATE "RegistrationFlow" SET "cancelledAt"=now(),"updatedAt"=now() WHERE "userId"=$1 AND "cancelledAt" IS NULL',
      [user.id],
    );
    await client.query(
      'INSERT INTO "AuditLog" (id,action,"entityId","requestId") VALUES ($1,$2,$3,$4)',
      [randomUUID(), 'SUPER_ADMIN_GRANTED_BY_OPERATOR', user.id, requestId],
    );
    await client.query('COMMIT');
    return {
      status: 'CONVERTED',
      revokedMemberships: memberships.rowCount ?? 0,
      revokedSessions: sessions.rowCount ?? 0,
      requestId,
    };
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  }
}
