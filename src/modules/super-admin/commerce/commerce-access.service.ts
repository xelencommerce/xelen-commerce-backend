import { Inject, Injectable } from '@nestjs/common';
import { Configuration } from '../../../config/environment.js';
import { DatabaseService } from '../../../infrastructure/database/database.service.js';
import { ApiError } from '../../../common/exceptions/api-error.js';
import type { AuthenticatedUser } from '../../../types/auth.js';
import { COMMERCE_DATA_SOURCE } from './commerce.types.js';
import type { CommerceDataSource } from './commerce.source.js';
@Injectable()
export class CommerceSampleAccess {
  constructor(
    private readonly config: Configuration,
    private readonly db: DatabaseService,
    @Inject(COMMERCE_DATA_SOURCE) private readonly source: CommerceDataSource,
  ) {}
  async run<T>(
    user: AuthenticatedUser,
    requestId: string,
    action: string,
    read: (source: CommerceDataSource) => T,
  ): Promise<T> {
    const env = this.config.values;
    if (
      env.COMMERCE_DATA_SOURCE !== 'figma-sample' ||
      env.NODE_ENV === 'production' ||
      env.DATABASE_ENVIRONMENT === 'production'
    )
      throw new ApiError(
        503,
        'COMMERCE_SOURCE_UNAVAILABLE',
        'The commerce data source is not configured. Samples require explicit nonproduction configuration.',
      );
    // Existing protected platform transaction rechecks the role and TOTP session and audits only this fixed action, never form/message content.
    return this.db.platform(user, 'PLATFORM_COMMERCE_SAMPLE_' + action, requestId, async () =>
      read(this.source),
    );
  }
}
