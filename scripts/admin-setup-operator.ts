import { randomBytes, randomUUID } from 'node:crypto';
import type pg from 'pg';
import type { CryptoService } from '../src/infrastructure/security/crypto.service.js';
import type { PasswordService } from '../src/modules/auth/password.service.js';
import {
  emailTokenKinds,
  encryptedEmailPayload,
  publicSetupOrigin,
} from '../src/infrastructure/email/email-message.js';

export interface HandoverInput {
  expectedUserId: string;
  currentEmail: string;
  taphaEmail: string;
  asadEmail: string;
  origin: string;
}
interface OperatorServices {
  crypto: CryptoService;
  passwords: PasswordService;
}
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
function email(value: string) {
  if (
    value !== value.trim().toLowerCase() ||
    value.length > 254 ||
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)
  )
    throw new Error('Use a reviewed, normalized email address.');
}
async function adminRole(client: pg.Client) {
  const result = await client.query<{
    id: string;
  }>(`SELECT r.id FROM "Role" r WHERE r.name='SUPER_ADMIN' AND r.scope='PLATFORM' AND EXISTS
    (SELECT 1 FROM "RolePermission" rp JOIN "Permission" p ON p.id=rp."permissionId" WHERE rp."roleId"=r.id AND p.key='platform.dashboard.read')`);
  if (!result.rows[0])
    throw new Error('The existing Super Admin role and permissions are required.');
  return result.rows[0].id;
}
async function assertOperator(client: pg.Client) {
  const result = await client.query<{ permitted: boolean }>(
    `SELECT has_table_privilege(current_user, '"UserRole"', 'INSERT') AS permitted`,
  );
  if (!result.rows[0]?.permitted) throw new Error('An authorized operator connection is required.');
}
async function begin(client: pg.Client, readonly = false) {
  await client.query(readonly ? 'BEGIN READ ONLY' : 'BEGIN');
  // Fail closed if this operator cannot see all RLS-protected memberships/audit history.
  // row_security=off raises an error for filtered access; it does not disable a policy.
  await client.query('SET LOCAL row_security=off');
  await client.query("SET LOCAL lock_timeout='5s'");
  await client.query("SET LOCAL statement_timeout='15s'");
}
async function invalidate(client: pg.Client, userId: string) {
  await client.query(
    'UPDATE "Session" SET "revokedAt"=now(),"updatedAt"=now() WHERE "userId"=$1 AND "revokedAt" IS NULL',
    [userId],
  );
  await client.query(
    'UPDATE "RefreshToken" SET "consumedAt"=coalesce("consumedAt",now()) WHERE "sessionId" IN (SELECT id FROM "Session" WHERE "userId"=$1)',
    [userId],
  );
  await client.query(
    'UPDATE "MfaChallenge" SET "consumedAt"=now(),"pendingSecretCipher"=NULL,"otpHash"=NULL WHERE "userId"=$1 AND "consumedAt" IS NULL',
    [userId],
  );
  await client.query(
    'UPDATE "UserToken" SET "usedAt"=now() WHERE "userId"=$1 AND "usedAt" IS NULL',
    [userId],
  );
  await client.query(
    'UPDATE "RegistrationFlow" SET "cancelledAt"=now(),"updatedAt"=now() WHERE "userId"=$1 AND "cancelledAt" IS NULL',
    [userId],
  );
  await client.query('DELETE FROM "EmailOutbox" WHERE "userId"=$1', [userId]);
}
async function audit(client: pg.Client, userId: string, action: string, requestId: string) {
  // Null actor identifies an operator action; the correlation ID joins both sides of the transfer.
  await client.query(
    'INSERT INTO "AuditLog" (id,"entityId",action,"requestId") VALUES ($1,$2,$3,$4)',
    [randomUUID(), userId, action, requestId],
  );
}
async function invitation(
  client: pg.Client,
  services: OperatorServices,
  userId: string,
  to: string,
  purpose: 'admin-invitation' | 'admin-mfa-reset',
  origin: string,
) {
  const raw = services.crypto.token();
  const expiresAt = new Date(Date.now() + 24 * 3600000);
  const kind = emailTokenKinds[purpose];
  await client.query(
    'INSERT INTO "UserToken" (id,"userId",purpose,"tokenHash","expiresAt") VALUES ($1,$2,$3,$4,$5)',
    [randomUUID(), userId, kind.purpose, services.crypto.digest(kind.domain, raw), expiresAt],
  );
  await client.query(
    'INSERT INTO "EmailOutbox" (id,"userId","payloadCipher","expiresAt") VALUES ($1,$2,$3,$4)',
    [
      randomUUID(),
      userId,
      encryptedEmailPayload(services.crypto, to, purpose, raw, origin),
      expiresAt,
    ],
  );
}
async function inspectHandover(client: pg.Client, input: HandoverInput, lock: boolean) {
  const roleId = await adminRole(client);
  const account = await client.query<{
    id: string;
    email: string;
    status: string;
    verified: boolean;
  }>(
    `SELECT id,email,status,"emailVerifiedAt" IS NOT NULL AS verified FROM "User" WHERE id=$1 ${lock ? 'FOR UPDATE' : ''}`,
    [input.expectedUserId],
  );
  const user = account.rows[0];
  if (!user) throw new Error('The reviewed source account does not exist.');
  const completed = await client.query<{ requestId: string }>(
    'SELECT "requestId" FROM "AuditLog" WHERE "entityId"=$1 AND action=$2',
    [user.id, 'ADMIN_EMAIL_TRANSFERRED_BY_OPERATOR'],
  );
  if (completed.rows[0]) {
    const asad = await client.query<{ id: string }>(
      `SELECT u.id FROM "User" u JOIN "AuditLog" a ON a."entityId"=u.id AND a.action='ADMIN_PROVISIONED_BY_OPERATOR'
      JOIN "UserRole" ur ON ur."userId"=u.id AND ur."roleId"=$3 WHERE u.email=$1 AND a."requestId"=$2`,
      [input.asadEmail, completed.rows[0].requestId, roleId],
    );
    if (user.email !== input.taphaEmail || !asad.rows[0])
      throw new Error('Prior handover state differs; manual review is required.');
    return {
      status: 'ALREADY_HANDED_OVER' as const,
      taphaUserId: user.id,
      asadUserId: asad.rows[0].id,
    };
  }
  if (user.email !== input.currentEmail || user.status !== 'ACTIVE' || !user.verified)
    throw new Error('The reviewed source email, UUID and active verified state must match.');
  const roles = await client.query<{ roleId: string }>(
    'SELECT "roleId" FROM "UserRole" WHERE "userId"=$1',
    [user.id],
  );
  if (roles.rowCount !== 1 || roles.rows[0]?.roleId !== roleId)
    throw new Error('The source must have exactly the reviewed Super Admin role.');
  const memberships = await client.query(
    'SELECT id FROM "MerchantMembership" WHERE "userId"=$1 AND status=\'ACTIVE\'',
    [user.id],
  );
  if (memberships.rowCount) throw new Error('Active merchant memberships require separate review.');
  const factors = await client.query<{ kind: string }>(
    'SELECT kind FROM "MfaMethod" WHERE "userId"=$1',
    [user.id],
  );
  if (factors.rowCount !== 1 || factors.rows[0]?.kind !== 'TOTP')
    throw new Error('The source must have exactly the reviewed TOTP enrollment.');
  const conflict = await client.query(
    'SELECT id FROM "User" WHERE email = ANY($1::text[]) AND id<>$2',
    [[input.taphaEmail, input.asadEmail], user.id],
  );
  if (conflict.rowCount)
    throw new Error('A destination email is already in use. No account was changed.');
  return { status: 'READY' as const, taphaUserId: user.id, roleId };
}
/** Operator-only transaction; callers must pin the staging endpoint before connecting. Dry run is read-only. */
export async function handoverAdmins(
  client: pg.Client,
  services: OperatorServices,
  input: HandoverInput,
  apply = false,
) {
  [input.currentEmail, input.taphaEmail, input.asadEmail].forEach(email);
  publicSetupOrigin(input.origin);
  if (
    !uuid.test(input.expectedUserId) ||
    input.currentEmail !== input.asadEmail ||
    input.taphaEmail === input.asadEmail
  )
    throw new Error('Supply the reviewed source UUID and distinct destination emails.');
  await assertOperator(client);
  // Expensive hashing happens before taking account locks. This password is unknowable to either administrator.
  const passwordHash = apply
    ? await services.passwords.hash(randomBytes(64).toString('base64url'))
    : '';
  await begin(client, !apply);
  try {
    if (apply)
      await client.query('SELECT pg_advisory_xact_lock(hashtext($1))', [
        `admin-handover:${input.expectedUserId}`,
      ]);
    const checked = await inspectHandover(client, input, apply);
    if (!apply || checked.status === 'ALREADY_HANDED_OVER') {
      await client.query('COMMIT');
      return checked;
    }
    const asadUserId = randomUUID();
    const requestId = `operator-handover-${randomUUID()}`;
    await invalidate(client, checked.taphaUserId);
    await client.query('DELETE FROM "MfaMethod" WHERE "userId"=$1', [checked.taphaUserId]);
    await client.query(
      'UPDATE "RecoveryCode" SET "usedAt"=coalesce("usedAt",now()) WHERE "userId"=$1',
      [checked.taphaUserId],
    );
    await client.query(
      'UPDATE "User" SET email=$2,status=\'PENDING\',"emailVerifiedAt"=NULL,"failedLogins"=0,"lockedUntil"=NULL,"updatedAt"=now() WHERE id=$1',
      [checked.taphaUserId, input.taphaEmail],
    );
    await client.query(
      'INSERT INTO "User" (id,email,"passwordHash","updatedAt") VALUES ($1,$2,$3,now())',
      [asadUserId, input.asadEmail, passwordHash],
    );
    await client.query('INSERT INTO "UserRole" ("userId","roleId") VALUES ($1,$2)', [
      asadUserId,
      checked.roleId,
    ]);
    await invitation(
      client,
      services,
      checked.taphaUserId,
      input.taphaEmail,
      'admin-mfa-reset',
      input.origin,
    );
    await invitation(
      client,
      services,
      asadUserId,
      input.asadEmail,
      'admin-invitation',
      input.origin,
    );
    await audit(client, checked.taphaUserId, 'ADMIN_EMAIL_TRANSFERRED_BY_OPERATOR', requestId);
    await audit(client, checked.taphaUserId, 'ADMIN_MFA_RESET_BY_OPERATOR', requestId);
    await audit(client, asadUserId, 'ADMIN_PROVISIONED_BY_OPERATOR', requestId);
    await client.query('COMMIT');
    return {
      status: 'HANDED_OVER' as const,
      taphaUserId: checked.taphaUserId,
      asadUserId,
      requestId,
    };
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  }
}

export async function resendAdminSetup(
  client: pg.Client,
  services: OperatorServices,
  userId: string,
  targetEmail: string,
  origin: string,
  apply = false,
) {
  email(targetEmail);
  publicSetupOrigin(origin);
  if (!uuid.test(userId)) throw new Error('Expected account UUID required.');
  await assertOperator(client);
  await begin(client, !apply);
  try {
    const roleId = await adminRole(client);
    const result = await client.query<{ status: string; email: string }>(
      `SELECT status,email FROM "User" WHERE id=$1 ${apply ? 'FOR UPDATE' : ''}`,
      [userId],
    );
    const user = result.rows[0];
    const role = await client.query('SELECT 1 FROM "UserRole" WHERE "userId"=$1 AND "roleId"=$2', [
      userId,
      roleId,
    ]);
    const methods = await client.query('SELECT 1 FROM "MfaMethod" WHERE "userId"=$1', [userId]);
    const previous = await client.query<{ purpose: string }>(
      'SELECT purpose FROM "UserToken" WHERE "userId"=$1 AND purpose IN (\'ADMIN_INVITATION\',\'ADMIN_MFA_RESET\') ORDER BY "createdAt" DESC,id DESC LIMIT 1',
      [userId],
    );
    if (
      !user ||
      user.email !== targetEmail ||
      user.status !== 'PENDING' ||
      !role.rowCount ||
      methods.rowCount ||
      !previous.rows[0]
    )
      throw new Error(
        'Only the reviewed pending administrator setup can be resent. Completed accounts cannot be reset.',
      );
    if (apply) {
      await invalidate(client, userId);
      await invitation(
        client,
        services,
        userId,
        targetEmail,
        previous.rows[0].purpose === 'ADMIN_INVITATION' ? 'admin-invitation' : 'admin-mfa-reset',
        origin,
      );
      await audit(
        client,
        userId,
        'ADMIN_SETUP_RESENT_BY_OPERATOR',
        `operator-resend-${randomUUID()}`,
      );
    }
    await client.query('COMMIT');
    return { status: apply ? 'QUEUED' : 'READY', userId };
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  }
}

export async function provisionAdmin(
  client: pg.Client,
  services: OperatorServices,
  targetEmail: string,
  origin: string,
  apply = false,
) {
  email(targetEmail);
  publicSetupOrigin(origin);
  await assertOperator(client);
  const passwordHash = apply
    ? await services.passwords.hash(randomBytes(64).toString('base64url'))
    : '';
  await begin(client, !apply);
  try {
    const roleId = await adminRole(client);
    if ((await client.query('SELECT id FROM "User" WHERE email=$1', [targetEmail])).rowCount)
      throw new Error('This email is already registered. No existing account was modified.');
    let userId: string | undefined;
    if (apply) {
      userId = randomUUID();
      await client.query(
        'INSERT INTO "User" (id,email,"passwordHash","updatedAt") VALUES ($1,$2,$3,now())',
        [userId, targetEmail, passwordHash],
      );
      await client.query('INSERT INTO "UserRole" ("userId","roleId") VALUES ($1,$2)', [
        userId,
        roleId,
      ]);
      await invitation(client, services, userId, targetEmail, 'admin-invitation', origin);
      await audit(
        client,
        userId,
        'ADMIN_PROVISIONED_BY_OPERATOR',
        `operator-provision-${randomUUID()}`,
      );
    }
    await client.query('COMMIT');
    return { status: apply ? 'QUEUED' : 'READY', ...(userId ? { userId } : {}) };
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  }
}
