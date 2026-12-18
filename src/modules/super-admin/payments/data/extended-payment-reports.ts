import type {
  ExtendedReportKind,
  PaymentKpi,
  ReportRange,
  ReportRow,
  ReportSection,
  ReportTableId,
} from '../report-types.js';
export const reportDefaults: Record<ExtendedReportKind, ReportRange> = {
  weekly: { start: '2027-07-08', end: '2027-07-15' },
  monthly: { start: '2027-07-01', end: '2027-07-31' },
  settlement: { start: '2027-07-01', end: '2027-07-15' },
  profitability: { start: '2027-07-01', end: '2027-07-15' },
};
export const reportSectionOptions: Record<ExtendedReportKind, ReportSection[]> = {
  weekly: [],
  settlement: [],
  monthly: [
    { id: 'financial', label: 'Financial summary' },
    { id: 'profitability', label: 'Merchant profitability' },
    { id: 'settlements', label: 'Settlement totals' },
    { id: 'risk', label: 'Risk overview' },
  ],
  profitability: [
    { id: 'gross', label: 'Gross revenue' },
    { id: 'fees', label: 'Fees breakdown' },
    { id: 'net', label: 'Net payable' },
  ],
};
export const reportDefaultSections: Record<ExtendedReportKind, string[]> = {
  weekly: [],
  settlement: [],
  monthly: ['financial', 'profitability', 'settlements'],
  profitability: ['gross', 'fees'],
};
export const extendedReportKpis: Record<ExtendedReportKind, PaymentKpi[]> = {
  weekly: [
    {
      title: 'Total revenue',
      value: '$8.72M',
      tag: '+4.3%',
      direction: 'up',
      tone: 'positive',
      description: 'Up 4.3% vs last week',
    },
    {
      title: 'Refund rate',
      value: '2.1%',
      tag: '−0.3%',
      direction: 'down',
      tone: 'positive',
      description: 'Down 0.3% vs last week',
    },
    {
      title: 'Chargeback rate',
      value: '0.42%',
      tag: 'Normal',
      tone: 'positive',
      description: 'Normal',
    },
    {
      title: 'New flags',
      value: '12',
      tag: '+3',
      direction: 'up',
      tone: 'negative',
      description: 'Up 3 vs last week',
    },
  ],
  monthly: [
    {
      title: 'Total revenue',
      value: '$34.82M',
      tag: '+6.1%',
      direction: 'up',
      tone: 'positive',
      description: 'Up 6.1% vs June',
    },
    {
      title: 'Net settlements',
      value: '$33.2M',
      tag: '+5.8%',
      direction: 'up',
      tone: 'positive',
      description: 'Up 5.8% vs June',
    },
    {
      title: 'Total merchants',
      value: '4,821',
      tag: '+47',
      direction: 'up',
      tone: 'positive',
      description: '47 new this month',
    },
    { title: 'Risk level', value: 'Low', description: 'Average across July' },
  ],
  settlement: [
    {
      title: 'Total settled',
      value: '$16.4M',
      tag: '+5.2%',
      direction: 'up',
      tone: 'positive',
      description: 'Up 5.2% vs previous period',
    },
    {
      title: 'Batches processed',
      value: '623',
      tag: '+12',
      direction: 'up',
      tone: 'positive',
      description: 'Up 12 vs previous period',
    },
    {
      title: 'Avg processing time',
      value: '14h',
      tag: '−1.5h',
      direction: 'down',
      tone: 'positive',
      description: '1.5h faster than previous period',
    },
  ],
  profitability: [
    {
      title: 'Total gross revenue',
      value: '$16.4M',
      tag: '+4.8%',
      direction: 'up',
      tone: 'positive',
      description: 'Up 4.8% vs previous period',
    },
    {
      title: 'Total fees collected',
      value: '$492K',
      tag: '+3.2%',
      direction: 'up',
      tone: 'positive',
      description: 'Up 3.2% vs previous period',
    },
    {
      title: 'Net payable',
      value: '$15.9M',
      tag: '+5.0%',
      direction: 'up',
      tone: 'positive',
      description: 'Up 5.0% vs previous period',
    },
    {
      title: 'Avg Margin',
      value: '3.0%',
      tag: '0.0%',
      description: 'No change vs previous period',
    },
  ],
};
const merchants = [
  'Apex Retail Solutions',
  'Giant Supply Co.',
  'CloudStream Media',
  'Nova Software',
  'Zenith Gadgets',
];
const weekly = merchants.map((merchant, index): ReportRow => ({
  id: `WR-${index + 1}`,
  merchant,
  rank: index + 1,
  revenue: ['$2.14M', '$1.85M', '$1.42M', '$1.12M', '$0.89M'][index]!,
  percent: ['24.5%', '21.2%', '16.3%', '12.8%', '10.2%'][index]!,
  transactions: ['24,842', '19,531', '15,120', '12,490', '9,842'][index]!,
  growth: ['+8.4%', '+6.1%', '+4.9%', '+3.2%', '+2.1%'][index]!,
}));
const monthly = merchants.map((merchant, index): ReportRow => ({
  id: `MR-${index + 1}`,
  merchant,
  rank: index + 1,
  revenue: ['$4.12M', '$3.85M', '$3.42M', '$2.90M', '$2.10M'][index]!,
  margin: ['97.1%', '97.0%', '96.9%', '96.8%', '96.6%'][index]!,
}));
const settlements: ReportRow[] = [
  ['Apex Retail Solutions', 4825000, 144750, 4680250, '2027-07-15', 'Completed'],
  ['Loom Logistics', 1240000, 37200, 1202800, '2027-07-14', 'Completed'],
  ['ByteStore Electronics', 3115000, 93450, 3021550, '2027-07-13', 'Pending'],
  ['Zenith Design Hub', 890000, 26700, 863300, '2027-07-12', 'Completed'],
  ['Apex Retail Solutions', 5210000, 156300, 5053700, '2027-07-11', 'Processing'],
  ['Velo Apparel', 1930000, 57900, 1872100, '2027-07-10', 'Completed'],
  ['Nova Cloud Systems', 2750000, 82500, 2667500, '2027-07-09', 'Completed'],
  ['Swift Delivery Services', 1480000, 44400, 1435600, '2027-07-08', 'Pending'],
  ['Pulse Wearables', 964000, 28920, 935080, '2027-07-07', 'Completed'],
  ['Ember Coffee Co', 621000, 18630, 602370, '2027-07-06', 'Failed'],
].map((values, index) => {
  const [merchant, grossCents, feeCents, netCents, date, status] = values as [
    string,
    number,
    number,
    number,
    string,
    NonNullable<ReportRow['status']>,
  ];
  return {
    id: `SR-${index + 1}`,
    merchant,
    grossCents,
    feeCents,
    netCents,
    date,
    status,
  };
});
const profitability: ReportRow[] = [
  ['Apex Retail Solutions', 214500000, 3217500, 208065000],
  ['Loom Logistics', 189000000, 2835000, 183330000],
  ['ByteStore Electronics', 142000000, 2130000, 137740000],
  ['Velo Apparel', 98000000, 1470000, 95060000],
  ['Nova Cloud Systems', 76000000, 1140000, 73720000],
  ['Zenith Design Hub', 54000000, 810000, 52380000],
  ['Swift Delivery Services', 38000000, 570000, 36860000],
  ['Pulse Wearables', 21000000, 315000, 20370000],
  ['Ember Coffee Co', 12400000, 186000, 12028000],
  ['Sol Cafe Ltd', 5850000, 87750, 5674500],
].map((values, index) => {
  const [merchant, grossCents, fee, netCents] = values as [string, number, number, number];
  return {
    id: `PR-${index + 1}`,
    merchant,
    rank: index + 1,
    grossCents,
    platformFeeCents: fee,
    processingFeeCents: fee,
    netCents,
    margin: '3.0%',
  };
});
function complete(first: ReportRow[], prefix: string): ReportRow[] {
  return [
    ...first,
    ...Array.from({ length: 156 - first.length }, (_, index) => ({
      ...first[index % first.length]!,
      id: `${prefix}-S${index + first.length + 1}`,
      merchant: `Sample report merchant ${index + first.length + 1}`,
      rank: index + first.length + 1,
    })),
  ];
}
export const extendedReportTables: Record<ReportTableId, ReportRow[]> = {
  'weekly-revenue': complete(weekly, 'WR'),
  'weekly-top': complete(weekly, 'WT'),
  'monthly-ranking': complete(monthly, 'MR'),
  'settlement-history': complete(settlements, 'SR'),
  profitability: complete(profitability, 'PR'),
};
export const weeklyFlags = [
  {
    merchant: 'GlobalTech Inc.',
    severity: 'Critical' as const,
    description: 'Unusual transaction volume detected in high-risk region',
    age: '2h ago',
  },
  {
    merchant: 'BrightMart',
    severity: 'Critical' as const,
    description: 'Volume 8.4× above daily average',
    age: '1d ago',
  },
  {
    merchant: 'CloudStream Media',
    severity: 'High' as const,
    description: '',
    age: '',
  },
];
export const monthlyFinancialLegend = [
  { label: 'Net payable', value: '$33,775,400', color: '#35b46f' },
  { label: 'Fees', value: '$1,044,600', color: '#345bc0' },
  { label: 'Refunds', value: '$712,000', color: '#e8ad38' },
  { label: 'Chargebacks', value: '$156,000', color: '#df343c' },
];
export const monthlyFinancialStats = [
  {
    title: 'Gross revenue',
    value: '$34.82M',
    tag: '+6.1%',
    tone: 'positive' as const,
  },
  {
    title: 'Fee rate',
    value: '3.0%',
    tag: 'No change',
    tone: 'positive' as const,
  },
  {
    title: 'Net ratio',
    value: '97.0%',
    tag: '+0.2%',
    tone: 'positive' as const,
  },
];
export const monthlyRiskStats = [
  {
    title: 'Active platform flags',
    value: '47',
    description: 'Up 6 vs last month',
    icon: 'flag',
  },
  {
    title: 'Critical security incidents',
    value: '4',
    description: 'Down 2 vs last month',
    icon: 'shield',
  },
  { title: 'Resolved', value: '23', description: 'Up 5', icon: 'check' },
  {
    title: 'Risk lifetime',
    value: '2.4 days',
    description: 'Down 0.6 days',
    icon: 'clock',
  },
  {
    title: 'Escalated actions',
    value: '2',
    description: 'No change',
    icon: 'trend',
  },
];
export const monthlySettlementStats = [
  {
    title: 'Batches dispatched',
    value: '1,247',
    tag: '+4.2%',
    tone: 'positive' as const,
  },
  {
    title: 'Volume settled',
    value: '$33.2M',
    tag: '+5.8%',
    tone: 'positive' as const,
  },
  {
    title: 'Avg processing time',
    value: '14h',
    tag: '−1.5h',
    tone: 'positive' as const,
  },
  {
    title: 'Failed settlements',
    value: '3',
    tag: '+1',
    tone: 'negative' as const,
  },
];
