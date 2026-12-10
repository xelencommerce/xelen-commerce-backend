import { Injectable } from '@nestjs/common';
import { Configuration, type Environment } from '../../config/environment.js';

/** Password-only UI review is never evidence of MFA or permission to use platform APIs. */
export function stagingAdminReviewUntil(
  env: Environment,
  user: { email: string; roles: string[] },
  now = Date.now(),
): Date | undefined {
  if (
    !['development', 'staging'].includes(env.NODE_ENV) ||
    env.DATABASE_ENVIRONMENT !== 'staging' ||
    !env.STAGING_ADMIN_REVIEW_EMAIL ||
    user.email !== env.STAGING_ADMIN_REVIEW_EMAIL ||
    !user.roles.includes('SUPER_ADMIN')
  )
    return undefined;
  const database = new URL(env.DATABASE_URL);
  if (
    database.hostname.replace('-pooler.', '.') !==
      'ep-restless-art-bb10fxsz.c-15.us-east-1.aws.neon.tech' ||
    database.pathname !== '/neondb'
  )
    return undefined;
  const until = Date.parse(env.STAGING_ADMIN_REVIEW_UNTIL);
  return Number.isFinite(until) && until > now ? new Date(until) : undefined;
}

@Injectable()
export class StagingAdminReview {
  constructor(private readonly config: Configuration) {}
  until(user: { email: string; roles: string[] }) {
    return stagingAdminReviewUntil(this.config.values, user);
  }
}
