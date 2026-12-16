export const paymentSections = [
  'ledger',
  'settlements',
  'pending',
  'refunds',
  'chargebacks',
  'failed',
] as const;
export type PaymentSection = (typeof paymentSections)[number];
export type PaymentStatus =
  'Pending' | 'Completed' | 'Failed' | 'Refunded' | 'Disputed' | 'Processing';
export interface PaymentRow {
  id: string;
  kind: PaymentSection;
  merchant: string;
  amount: number;
  status: string;
  timestamp: string;
  customer?: string;
  method?: string;
  fees?: number;
  net?: number;
  originalTransaction?: string;
  reason?: string;
  initiatedBy?: string;
  pendingMinutes?: number;
  resolutionMinutes?: number;
  resolvedAt?: string;
}
export type PaymentRecord = PaymentRow & { kind: 'ledger' | 'settlements'; status: PaymentStatus };
export type PendingPayment = PaymentRow & {
  kind: 'pending';
  net: number;
  pendingMinutes: number;
  resolutionMinutes: number;
  status: 'Pending' | 'Flagged';
};
export type RefundPayment = PaymentRow & {
  kind: 'refunds';
  reason: string;
  originalTransaction: string;
  initiatedBy: 'Client' | 'Merchant';
  status: 'Completed' | 'Processing' | 'Declined';
};
export type ChargebackPayment = PaymentRow & {
  kind: 'chargebacks';
  reason: string;
  status: 'Open' | 'Under review' | 'Won' | 'Lost';
};
export type FailedPayment = PaymentRow & {
  kind: 'failed';
  customer: string;
  reason: string;
  status: 'Retry scheduled' | 'No retry' | 'Retried';
};
export interface RiskFlag {
  id: string;
  merchant: string;
  type: string;
  severity: 'Critical' | 'High' | 'Medium';
  trigger: string;
  timestamp: string;
  status: 'Open' | 'Under review' | 'Dismissed';
}
export interface PaymentKpi {
  title: string;
  value: string;
  description: string;
  tag?: string;
  direction?: 'up' | 'down';
  tone?: 'positive' | 'negative';
}
export interface PaymentSnapshot {
  sections: Record<PaymentSection, readonly PaymentRow[]>;
  riskFlags: readonly RiskFlag[];
  settlementItems: readonly PaymentRecord[];
  transactionHistory: readonly (readonly string[])[];
  settlementHistory: readonly (readonly string[])[];
}
export interface PaymentsDataSource {
  snapshot(): PaymentSnapshot;
}
export const PAYMENTS_DATA_SOURCE = Symbol('PAYMENTS_DATA_SOURCE');
export const sampleMetadata = {
  dataSource: 'FIGMA_SAMPLE' as const,
  isSample: true as const,
  currency: 'USD',
  moneyEncoding: 'integer USD cents',
  persistent: false as const,
};
