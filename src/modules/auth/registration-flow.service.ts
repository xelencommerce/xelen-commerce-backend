import { Injectable } from '@nestjs/common';
import {
  DatabaseService,
  type Transaction,
} from '../../infrastructure/database/database.service.js';
import { CryptoService } from '../../infrastructure/security/crypto.service.js';
import { RateLimiter } from '../../infrastructure/database/rate-limiter.service.js';
import { ApiError } from '../../common/exceptions/api-error.js';
import { MfaService } from './mfa.service.js';

export const registrationLifetime = 3600;
const invalid = () =>
  new ApiError(401, 'INVALID_REGISTRATION_FLOW', 'Restart signup or sign in to continue.');
const expired = () =>
  new ApiError(
    410,
    'REGISTRATION_EXPIRED',
    'This signup continuation has expired. Sign in to continue.',
  );

/** Cookie proof authorizes only a single signup continuation, never an authenticated API. */
@Injectable()
export class RegistrationFlowService {
  constructor(
    private readonly db: DatabaseService,
    private readonly crypto: CryptoService,
    private readonly limiter: RateLimiter,
    private readonly mfa: MfaService,
  ) {}
  private hash(raw?: string) {
    if (!raw || !/^[A-Za-z0-9_-]{43}$/.test(raw)) throw invalid();
    return this.crypto.digest('registration-cookie', raw);
  }
  async create(tx: Transaction, email: string, userId: string | null, previous?: string) {
    await this.cancelCookie(previous, tx);
    const token = this.crypto.token();
    const expiresAt = new Date(Date.now() + registrationLifetime * 1000);
    const flow = await tx.registrationFlow.create({
      data: { requestedEmail: email, userId, cookieHash: this.hash(token), expiresAt },
    });
    return { flow, cookie: { token, expiresAt } };
  }
  async owned(id: string, raw?: string) {
    const cookieHash = this.hash(raw);
    const flow = await this.db.registrationFlow.findFirst({ where: { id, cookieHash } });
    if (!flow) throw invalid();
    return flow;
  }
  async status(id: string, raw: string | undefined, ip: string) {
    await this.limiter.hit('registration-status-ip', ip, 120, 60);
    const flow = await this.owned(id, raw);
    const expiresIn = Math.max(0, Math.floor((flow.expiresAt.getTime() - Date.now()) / 1000));
    if (!expiresIn || flow.cancelledAt) return { status: 'EXPIRED' as const, expiresIn: 0 };
    return {
      status: flow.claimedAt
        ? ('CLAIMED' as const)
        : flow.verifiedAt
          ? ('VERIFIED' as const)
          : ('PENDING' as const),
      expiresIn,
      email: flow.requestedEmail,
      resendAfter: Math.max(0, Math.ceil((flow.updatedAt.getTime() + 45000 - Date.now()) / 1000)),
    };
  }
  async claim(id: string, raw: string | undefined, ip: string) {
    await this.limiter.hit('registration-claim-ip', ip, 20, 60);
    const proof = await this.owned(id, raw);
    if (!proof.userId) {
      if (proof.expiresAt <= new Date() || proof.cancelledAt) throw expired();
      throw new ApiError(409, 'REGISTRATION_NOT_READY', 'Email verification is still pending.');
    }
    return this.db.auth(proof.userId, async (tx) => {
      const flow = await tx.registrationFlow.findFirst({
        where: { id, cookieHash: proof.cookieHash },
      });
      if (!flow) throw invalid();
      if (flow.cancelledAt || flow.expiresAt <= new Date()) throw expired();
      if (flow.claimedAt)
        throw new ApiError(
          409,
          'REGISTRATION_CLAIMED',
          'This continuation was already used. Sign in again.',
        );
      if (!flow.verifiedAt)
        throw new ApiError(409, 'REGISTRATION_NOT_READY', 'Email verification is still pending.');
      const consumed = await tx.registrationFlow.updateMany({
        where: { id, claimedAt: null, cancelledAt: null, expiresAt: { gt: new Date() } },
        data: { claimedAt: new Date() },
      });
      if (!consumed.count)
        throw new ApiError(409, 'REGISTRATION_CLAIMED', 'Restart by signing in.');
      const user = await tx.user.findUniqueOrThrow({
        where: { id: proof.userId! },
        include: { methods: true },
      });
      if (!user.emailVerifiedAt || user.status !== 'PENDING' || user.methods.length)
        return { status: 'SIGN_IN_REQUIRED' as const };
      await tx.auditLog.create({
        data: { actorId: user.id, action: 'REGISTRATION_CLAIMED', entityId: flow.id },
      });
      return this.mfa.issue(tx, user.id, 'REGISTRATION', false);
    });
  }
  async cancelCookie(raw?: string, tx: Transaction = this.db) {
    if (!raw || !/^[A-Za-z0-9_-]{43}$/.test(raw)) return;
    await tx.registrationFlow.updateMany({
      where: { cookieHash: this.hash(raw), cancelledAt: null, claimedAt: null },
      data: { cancelledAt: new Date() },
    });
  }
}
