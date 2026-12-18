export type PaymentKpi = {
  title: string;
  value: string;
  description: string;
  tag?: string;
  direction?: 'up' | 'down';
  tone?: 'positive' | 'negative';
};
export type ReportKind = 'daily' | 'weekly' | 'monthly' | 'settlement' | 'profitability';
export type ExtendedReportKind = Exclude<ReportKind, 'daily'>;
export type ReportRange = { start: string; end: string };
export type ReportRow = {
  id: string;
  merchant: string;
  rank?: number;
  revenue?: string;
  percent?: string;
  transactions?: string;
  growth?: string;
  grossCents?: number;
  feeCents?: number;
  netCents?: number;
  platformFeeCents?: number;
  processingFeeCents?: number;
  margin?: string;
  date?: string;
  status?: 'Completed' | 'Pending' | 'Processing' | 'Failed';
};
export type ReportTableId =
  'weekly-revenue' | 'weekly-top' | 'monthly-ranking' | 'settlement-history' | 'profitability';
export type ReportSection = { id: string; label: string };
export type ReportSelection = {
  kind: ReportKind;
  range: ReportRange;
  merchant: string;
  sections: string[];
};
