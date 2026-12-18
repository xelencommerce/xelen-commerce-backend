import type { ReportRow, ReportTableId } from '../report-types.js';
export type ReportColumn = {
  key: keyof ReportRow;
  label: string;
  width?: number;
  format?: 'money' | 'badge' | 'growth';
  mono?: boolean;
};
export const reportTableConfig: Record<
  ReportTableId,
  { title: string; size: number; columns: ReportColumn[] }
> = {
  'weekly-revenue': {
    title: 'Revenue by merchant',
    size: 5,
    columns: [
      { key: 'merchant', label: 'Merchant' },
      { key: 'revenue', label: 'Revenue', width: 200, mono: true },
      { key: 'percent', label: '% of total', width: 200, mono: true },
    ],
  },
  'weekly-top': {
    title: 'Top-performing merchants',
    size: 5,
    columns: [
      { key: 'rank', label: 'Rank', width: 80, mono: true },
      { key: 'merchant', label: 'Merchant' },
      { key: 'transactions', label: 'Transactions', width: 180, mono: true },
      { key: 'revenue', label: 'Revenue', width: 180, mono: true },
      { key: 'growth', label: 'Growth', width: 140, format: 'growth' },
    ],
  },
  'monthly-ranking': {
    title: 'Merchant profitability ranking',
    size: 5,
    columns: [
      { key: 'rank', label: 'Rank', width: 80, mono: true },
      { key: 'merchant', label: 'Merchant' },
      { key: 'revenue', label: 'Net revenue', width: 200, mono: true },
      { key: 'margin', label: 'Margin', width: 160, mono: true },
    ],
  },
  'settlement-history': {
    title: 'Settlement history',
    size: 10,
    columns: [
      { key: 'merchant', label: 'Merchant' },
      { key: 'grossCents', label: 'Gross amount', width: 172, format: 'money' },
      { key: 'feeCents', label: 'Fees', width: 172, format: 'money' },
      { key: 'netCents', label: 'Net settled', width: 172, format: 'money' },
      { key: 'date', label: 'Settlement date', width: 172 },
      { key: 'status', label: 'Status', width: 172, format: 'badge' },
    ],
  },
  profitability: {
    title: 'Merchant profitability',
    size: 10,
    columns: [
      { key: 'rank', label: 'Rank', width: 64, mono: true },
      { key: 'merchant', label: 'Merchant' },
      {
        key: 'grossCents',
        label: 'Gross revenue',
        width: 160,
        format: 'money',
      },
      {
        key: 'platformFeeCents',
        label: 'Platform fee (1.5%)',
        width: 160,
        format: 'money',
      },
      {
        key: 'processingFeeCents',
        label: 'Processing fee (1.5%)',
        width: 170,
        format: 'money',
      },
      { key: 'netCents', label: 'Net payable', width: 160, format: 'money' },
      { key: 'margin', label: 'Fee margin', width: 100, mono: true },
    ],
  },
};
