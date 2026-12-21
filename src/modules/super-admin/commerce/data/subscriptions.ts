import type { CommerceKpi } from '../commerce.types.js';
import type { SubscriptionPlan } from '../commerce.types.js';
export const subscriptionPlans: SubscriptionPlan[] = [
  {
    id: 'basic',
    name: 'Basic',
    cents: 4900,
    billing: 'Monthly',
    merchants: 412,
    features: 8,
    status: 'Active',
    updated: '2027-10-12',
  },
  {
    id: 'pro',
    name: 'Pro',
    cents: 14900,
    billing: 'Monthly',
    merchants: 286,
    features: 13,
    status: 'Active',
    updated: '2027-10-08',
  },
  {
    id: 'premium',
    name: 'Premium',
    cents: 29900,
    billing: 'Monthly, Annual',
    merchants: 94,
    features: 17,
    status: 'Active',
    updated: '2027-10-02',
  },
  {
    id: 'starter-legacy',
    name: 'Starter (legacy)',
    cents: 1900,
    billing: 'Monthly',
    merchants: 0,
    features: 4,
    status: 'Inactive',
    updated: '2027-08-14',
  },
];
export const subscriptionKpis: CommerceKpi[] = [
  {
    title: 'Total subscription plans',
    value: '4',
    description: 'All statuses',
  },
  { title: 'Active plans', value: '3', description: '1 inactive' },
  {
    title: 'Subscribed merchants',
    value: '792',
    description: 'Across all active plans',
    tag: '+4.1%',
    direction: 'up',
    tone: 'positive',
  },
  {
    title: 'Merchants without a plan',
    value: '12',
    description: 'Awaiting plan assignment',
  },
];
