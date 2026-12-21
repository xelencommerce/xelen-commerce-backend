import { Injectable } from '@nestjs/common';
import { ApiError } from '../../../common/exceptions/api-error.js';
import { paginate } from '../../../common/utils/sample-query.js';
import type { AuthenticatedUser } from '../../../types/auth.js';
import { commerceSampleMetadata } from './commerce.types.js';
import { CommerceSampleAccess } from './commerce-access.service.js';
import type { SubscriptionQueryDto } from './dto/commerce-query.dto.js';
@Injectable()
export class SubscriptionsService {
  constructor(private readonly samples: CommerceSampleAccess) {}
  overview(user: AuthenticatedUser, requestId: string) {
    return this.samples.run(user, requestId, 'SUBSCRIPTIONS_OVERVIEW', (source) => ({
      ...commerceSampleMetadata,
      kpis: source.subscriptionKpis(),
      billingAvailable: false,
      planEditingAvailable: false,
      featureConfigurationAvailable: false,
    }));
  }
  list(user: AuthenticatedUser, requestId: string, query: SubscriptionQueryDto) {
    return this.samples.run(user, requestId, 'SUBSCRIPTIONS_LIST', (source) => {
      const term = query.q?.trim().toLowerCase();
      const rows = source
        .plans()
        .filter(
          (p) =>
            (!term || p.name.toLowerCase().includes(term)) &&
            (!query.status || query.status === p.status),
        );
      if (query.sort) {
        const key = query.sort;
        rows.sort((a, b) => {
          const left = a[key],
            right = b[key];
          return (
            (typeof left === 'number' && typeof right === 'number'
              ? left - right
              : String(left).localeCompare(String(right))) *
              (query.direction === 'desc' ? -1 : 1) || a.id.localeCompare(b.id)
          );
        });
      }
      return { ...commerceSampleMetadata, ...paginate(rows, query) };
    });
  }
  detail(user: AuthenticatedUser, requestId: string, id: string) {
    return this.samples.run(user, requestId, 'SUBSCRIPTION_DETAIL', (source) => {
      const plan = source.plans().find((p) => p.id === id);
      if (!plan)
        throw new ApiError(
          404,
          'SAMPLE_PLAN_NOT_FOUND',
          'The requested sample plan was not found.',
        );
      return {
        ...commerceSampleMetadata,
        plan,
        totalReferenceFeatures: 17,
        featureDefinitionsAvailable: false,
        billingAvailable: false,
      };
    });
  }
}
