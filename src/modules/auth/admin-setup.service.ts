import { Injectable } from '@nestjs/common';
import {
  DatabaseService,
  type Transaction,
} from '../../infrastructure/database/database.service.js';
import { CryptoService } from '../../infrastructure/security/crypto.service.js';
import { RateLimiter } from '../../infrastructure/database/rate-limiter.service.js';
import { ApiError } from '../../common/exceptions/api-error.js';
import { PasswordService } from './password.service.js';
import { MfaService } from './mfa.service.js';
import type { AdminSetupAcceptDto } from './dto/admin-setup.dto.js';
import type { RequestContext } from '../../types/auth.js';
import { emailTokenKinds } from '../../infrastructure/email/email-message.js';

const invalidSetup = () =>
  new ApiError(
    401,
    'INVALID_ADMIN_SETUP',
    'This setup link cannot be used. Ask the authorized operator for a new invitation.',
  );
@Injectable()
export class AdminSetupService {
  constructor(
    private readonly db: DatabaseService,
    private readonly crypto: CryptoService,
    private readonly passwords: PasswordService,
    private readonly mfa: MfaService,
    private readonly limiter: RateLimiter,
  ) {}
  private async reference(raw: string) {
    const candidates = (['admin-invitation', 'admin-mfa-reset'] as const).map((kind) => ({
      purpose: emailTokenKinds[kind].purpose,
      tokenHash: this.crypto.digest(emailTokenKinds[kind].domain, raw),
    }));
    const token = await this.db.userToken.findFirst({ where: { OR: candidates } });
    if (!token) throw invalidSetup();
    return token;
  }
  private async eligible(tx: Transaction, tokenId: string) {
    const grant = await tx.userToken.findUnique({
      where: { id: tokenId },
      include: {
        user: {
          include: {
            methods: true,
            platformRoles: {
              include: { role: { include: { permissions: { include: { permission: true } } } } },
            },
          },
        },
      },
    });
    if (
      !grant ||
      grant.usedAt ||
      grant.expiresAt <= new Date() ||
      !['ADMIN_INVITATION', 'ADMIN_MFA_RESET'].includes(grant.purpose) ||
      grant.user.status !== 'PENDING' ||
      grant.user.methods.length ||
      !grant.user.platformRoles.some(
        ({ role }) =>
          role.name === 'SUPER_ADMIN' &&
          role.scope === 'PLATFORM' &&
          role.permissions.some(({ permission }) => permission.key === 'platform.dashboard.read'),
      )
    )
      throw invalidSetup();
    return grant;
  }
  async context(raw: string, ip: string) {
    await this.limiter.hit('admin-context-ip', ip, 30, 60);
    const reference = await this.reference(raw);
    return this.db.auth(reference.userId, async (tx) => {
      const grant = await this.eligible(tx, reference.id);
      const [local, host] = grant.user.email.split('@');
      return {
        maskedEmail: `${local?.slice(0, 1)}•••@${host}`,
        passwordAction:
          grant.purpose === 'ADMIN_INVITATION' ? ('CREATE' as const) : ('CONFIRM' as const),
        expiresIn: Math.max(0, Math.floor((grant.expiresAt.valueOf() - Date.now()) / 1000)),
      };
    });
  }
  async accept(input: AdminSetupAcceptDto, context: RequestContext) {
    await this.limiter.hit('admin-accept-ip', context.ip, 15, 900);
    await this.limiter.hit(
      'admin-accept-token',
      this.crypto.digest('admin-attempts', input.token),
      5,
      900,
    );
    const reference = await this.reference(input.token);
    const result = await this.db.auth(reference.userId, async (tx) => {
      const grant = await this.eligible(tx, reference.id);
      if (grant.user.lockedUntil && grant.user.lockedUntil > new Date()) throw invalidSetup();
      const creating = grant.purpose === 'ADMIN_INVITATION';
      if (
        creating &&
        (!/^(?=.*[A-Z])(?=.*[0-9])(?=.*[^A-Za-z0-9\s]).{8,128}$/s.test(input.password) ||
          input.password !== input.confirmPassword)
      )
        throw new ApiError(
          400,
          'VALIDATION_ERROR',
          'Use a valid password and matching confirmation.',
        );
      if (!creating && !(await this.passwords.verify(grant.user.passwordHash, input.password))) {
        await tx.auditLog.create({
          data: {
            actorId: grant.userId,
            entityId: grant.userId,
            action: 'ADMIN_SETUP_REJECTED',
            requestId: context.requestId,
          },
        });
        return null;
      }
      const consumed = await tx.userToken.updateMany({
        where: { id: grant.id, usedAt: null, expiresAt: { gt: new Date() } },
        data: { usedAt: new Date() },
      });
      if (consumed.count !== 1) throw invalidSetup();
      await tx.user.update({
        where: { id: grant.userId },
        data: {
          ...(creating ? { passwordHash: await this.passwords.hash(input.password) } : {}),
          emailVerifiedAt: new Date(),
          failedLogins: 0,
          lockedUntil: null,
        },
      });
      await tx.auditLog.create({
        data: {
          actorId: grant.userId,
          entityId: grant.userId,
          action: 'ADMIN_SETUP_ACCEPTED',
          requestId: context.requestId,
        },
      });
      return this.mfa.issue(tx, grant.userId, 'ADMIN_SETUP', false);
    });
    if (!result) throw invalidSetup();
    return result;
  }
}
