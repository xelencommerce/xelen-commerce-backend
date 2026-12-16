import type { RiskFlag } from '../payments.types.js';
const first: RiskFlag[] = [
  [
    'Apex Retail Solutions',
    'High refund rate',
    'Critical',
    '12.4% refund rate',
    '2027-07-15T09:34:00Z',
    'Open',
  ],
  [
    'Giant Supply Co.',
    'Volume spike',
    'Medium',
    '3.2× avg volume',
    '2027-07-14T14:21:00Z',
    'Under review',
  ],
  [
    'CloudStream Media',
    'Suspicious pattern',
    'High',
    '45 operations in 1h',
    '2027-07-13T11:05:00Z',
    'Under review',
  ],
  [
    'Nova Software',
    'High refund rate',
    'Medium',
    '6.8% refund rate',
    '2027-07-12T16:48:00Z',
    'Open',
  ],
  [
    'Zenith Gadgets',
    'Volume spike',
    'High',
    '5.1× avg volume',
    '2027-07-11T08:12:00Z',
    'Under review',
  ],
  [
    'Titan Logistics',
    'Suspicious pattern',
    'Medium',
    '28 operations in 1h',
    '2027-07-10T19:33:00Z',
    'Open',
  ],
  [
    'Urban Outfitters Plus',
    'High refund rate',
    'High',
    '9.7% refund rate',
    '2027-07-10T07:45:00Z',
    'Under review',
  ],
  [
    'BrightMart',
    'Volume spike',
    'Critical',
    '8.4× avg volume',
    '2027-07-09T13:22:00Z',
    'Under review',
  ],
  [
    'Home Essentials Store',
    'Suspicious pattern',
    'Medium',
    '31 operations in 1h',
    '2027-07-08T10:56:00Z',
    'Open',
  ],
  ['Meridian Foods', 'Volume spike', 'High', '4.6× avg volume', '2027-07-07T15:09:00Z', 'Open'],
].map((row, index) => {
  const [merchant, type, severity, trigger, timestamp, status] = row as [
    string,
    string,
    RiskFlag['severity'],
    string,
    string,
    RiskFlag['status'],
  ];
  return {
    id: `FLG-${9021 + index}`,
    merchant,
    type,
    severity,
    trigger,
    timestamp,
    status,
  };
});
export const riskFlags: RiskFlag[] = [
  ...first,
  ...Array.from({ length: 37 }, (_, index): RiskFlag => ({
    ...first[index % 10]!,
    id: `FLG-S${String(index + 11).padStart(4, '0')}`,
    merchant: `Sample risk merchant ${index + 11}`,
    severity: index < 2 ? 'Critical' : 'Medium',
    status: index < 7 ? 'Under review' : 'Open',
  })),
];
