import type { PaymentKpi } from '../payments.types.js';
export const REPORT_REFERENCE_DATE = '2027-07-15';
export const paymentReports = [
  {
    id: 'daily',
    title: 'Daily report',
    description:
      'Platform transaction summary, settlement summary and flag count for a single day.',
  },
  {
    id: 'weekly',
    title: 'Weekly report',
    description:
      'Revenue by merchant, refund and chargeback rates, top-performing merchants and new flags.',
  },
  {
    id: 'monthly',
    title: 'Monthly report',
    description:
      'Full financial summary, merchant profitability ranking, settlement totals and risk overview.',
  },
  {
    id: 'settlement',
    title: 'Settlement report',
    description: 'Per-merchant settlement history for a selected period.',
  },
  {
    id: 'profitability',
    title: 'Merchant profitability report',
    description: 'Gross revenue, fees and net payable per merchant for a selected period.',
  },
] as const;
export const dailyReportKpis: PaymentKpi[] = [
  {
    title: 'Total transactions',
    value: '12,847',
    description: 'Up 5.2% vs yesterday',
    tag: '+5.2%',
    direction: 'up',
    tone: 'positive',
  },
  {
    title: 'Total settled',
    value: '$1.24M',
    description: 'Up 3.1% vs yesterday',
    tag: '+3.1%',
    direction: 'up',
    tone: 'positive',
  },
  {
    title: 'Active flags',
    value: '7',
    description: 'Down 2 vs yesterday',
    tag: '−2',
    direction: 'down',
    tone: 'positive',
  },
];
export const dailySettlementSummary: [string, string][] = [
  ['Gross amount', '$1,284,320.00'],
  ['Fees deducted', '−$38,529.60'],
  ['Net settled', '$1,245,790.40'],
  ['Batches processed', '47'],
  ['Avg batch size', '$26,506'],
];
export const dailyFlagSummary = [
  { type: 'Volume spike', count: 3, change: 1 },
  { type: 'High refund rate', count: 2, change: 0 },
  { type: 'Suspicious pattern', count: 2, change: -1 },
];
// Relative heights traced visually. Only the 12:00 peak of 700 is labelled in Figma.
export const dailyBarHeights = [
  17, 11, 8, 6, 5, 8, 16, 37, 60, 80, 87, 91, 100, 94, 88, 84, 80, 86, 91, 83, 67, 51, 36, 24,
];
