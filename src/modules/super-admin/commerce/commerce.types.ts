export const storeSections = ['catalogue', 'inventory', 'orders', 'returns', 'customers'] as const;
export type StoreSection = (typeof storeSections)[number];
// Figma-aligned backend snapshot contract; no frontend imports at runtime.
export interface StoreRow {
  id: string;
  kind: StoreSection;
  title: string;
  status: string;
  date: string;
  isReference: boolean;
  sku?: string;
  category?: string;
  amountCents?: number;
  shareLink?: string;
  stock?: number;
  variant?: string;
  reserved?: number;
  available?: number;
  warehouse?: string;
  customer?: string;
  email?: string;
  phone?: string;
  location?: string;
  items?: number;
  payment?: string;
  fulfillment?: string;
  shipping?: string;
  orderId?: string;
  reason?: string;
  orders?: number;
  segment?: string;
  lastPurchase?: string;
}
export const storeFilterKeys = [
  'statuses',
  'categories',
  'levels',
  'warehouses',
  'payments',
  'fulfillments',
  'shipping',
  'reasons',
  'customers',
  'locations',
] as const;
export type StoreFilterKey = (typeof storeFilterKeys)[number];
export type StoreMerchant = {
  id: string;
  name: string;
  products: number;
  logo?: string;
};
export type StockHistoryRow = {
  date: string;
  adjustment: string;
  change: number;
  total: number;
  actor: string;
  reason: string;
};

export interface CommerceKpi {
  title: string;
  value: string;
  description: string;
  tag?: string;
  direction?: 'up' | 'down';
  tone?: 'positive' | 'negative';
}
export interface CommerceMessage {
  id: string;
  author: string;
  text: string;
  time: string;
  outgoing: boolean;
}
export interface SubscriptionPlan {
  id: string;
  name: string;
  cents: number;
  billing: string;
  merchants: number;
  features: number;
  status: string;
  updated: string;
}
export const COMMERCE_DATA_SOURCE = Symbol('COMMERCE_DATA_SOURCE');
export const commerceSampleMetadata = {
  dataSource: 'FIGMA_SAMPLE' as const,
  isSample: true as const,
  persistent: false as const,
  currency: 'USD' as const,
  moneyEncoding: 'integer USD cents' as const,
};
