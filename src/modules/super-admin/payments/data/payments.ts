import type { PaymentRecord, PaymentStatus } from '../payments.types.js';

// Visible records transcribed from the supplied public Figma prototypes.
// Money uses integer cents. These are frontend references, never payment records.
export const PAYMENTS_REFERENCE_TODAY = '2027-07-20';
const transactions: PaymentRecord[] = [
  {
    id: 'TXN-89462',
    kind: 'ledger',
    merchant: 'Healthy Eats Market',
    customer: 'Ava Johnson',
    amount: 65000,
    method: 'Card',
    status: 'Pending',
    timestamp: '2027-07-20T15:50:00Z',
  },
  {
    id: 'TXN-89461',
    kind: 'ledger',
    merchant: 'Giant Supply Co.',
    customer: 'Ethan Clark',
    amount: 720000,
    method: 'Wire Transfer',
    status: 'Completed',
    timestamp: '2027-07-19T08:25:00Z',
  },
  {
    id: 'TXN-89460',
    kind: 'ledger',
    merchant: 'Home Essentials Store',
    customer: 'Olivia Green',
    amount: 30000,
    method: 'Credit Card',
    status: 'Completed',
    timestamp: '2027-07-18T12:00:00Z',
  },
  {
    id: 'TXN-89459',
    kind: 'ledger',
    merchant: 'Tech Gear Hub',
    customer: 'David Brown',
    amount: 110000,
    method: 'Debit Card',
    status: 'Failed',
    timestamp: '2027-07-17T13:30:00Z',
  },
  {
    id: 'TXN-89458',
    kind: 'ledger',
    merchant: 'Elite Consultancy',
    customer: 'Sarah Lee',
    amount: 250000,
    method: 'Invoice',
    status: 'Pending',
    timestamp: '2027-07-16T10:45:00Z',
  },
  {
    id: 'TXN-89457',
    kind: 'ledger',
    merchant: 'City Fashion Co.',
    customer: 'John Smith',
    amount: 45000,
    method: 'Credit Card',
    status: 'Refunded',
    timestamp: '2027-07-15T16:00:00Z',
  },
  {
    id: 'TXN-89456',
    kind: 'ledger',
    merchant: 'Bulk Buy Supply',
    customer: 'Nina Patel',
    amount: 98000,
    method: 'Bank Transfer',
    status: 'Completed',
    timestamp: '2027-07-14T11:20:00Z',
  },
  {
    id: 'TXN-89455',
    kind: 'ledger',
    merchant: 'Global Trade Hub',
    customer: 'Lucas Martinez',
    amount: 125000,
    method: 'PayPal',
    status: 'Pending',
    timestamp: '2027-07-13T09:15:00Z',
  },
  {
    id: 'TXN-89453',
    kind: 'ledger',
    merchant: 'Apex Retail Solutions',
    customer: 'Emma Wilson',
    amount: 34200,
    method: 'Credit Card',
    status: 'Completed',
    timestamp: '2027-07-12T14:32:05Z',
  },
  {
    id: 'TXN-89451',
    kind: 'ledger',
    merchant: 'Urban Outfitters Plus',
    customer: 'Liam Carter',
    amount: 21540,
    method: 'Card',
    status: 'Disputed',
    timestamp: '2027-07-11T18:47:00Z',
  },
];
const settlements: PaymentRecord[] = [
  {
    id: 'STL-88453',
    kind: 'settlements',
    merchant: 'Apex Retail Solutions',
    amount: 452000,
    fees: 13108,
    net: 438892,
    status: 'Pending',
    timestamp: '2027-07-12T00:00:00Z',
  },
  {
    id: 'STL-88452',
    kind: 'settlements',
    merchant: 'Giant Supply Co.',
    amount: 1234000,
    fees: 35786,
    net: 1198214,
    status: 'Processing',
    timestamp: '2027-07-12T00:00:00Z',
  },
  {
    id: 'STL-88451',
    kind: 'settlements',
    merchant: 'Elite Consultancy',
    amount: 290000,
    fees: 8410,
    net: 281590,
    status: 'Completed',
    timestamp: '2027-07-11T00:00:00Z',
  },
  {
    id: 'STL-88450',
    kind: 'settlements',
    merchant: 'Home Essentials Store',
    amount: 187550,
    fees: 5439,
    net: 182111,
    status: 'Failed',
    timestamp: '2027-07-11T00:00:00Z',
  },
  {
    id: 'STL-88449',
    kind: 'settlements',
    merchant: 'City Fashion Co.',
    amount: 545000,
    fees: 15805,
    net: 529195,
    status: 'Completed',
    timestamp: '2027-07-10T00:00:00Z',
  },
  {
    id: 'STL-88448',
    kind: 'settlements',
    merchant: 'Tech Dose Hub',
    amount: 312000,
    fees: 9048,
    net: 302952,
    status: 'Completed',
    timestamp: '2027-07-10T00:00:00Z',
  },
  {
    id: 'STL-88447',
    kind: 'settlements',
    merchant: 'Healthy Eats Market',
    amount: 98000,
    fees: 2842,
    net: 95158,
    status: 'Processing',
    timestamp: '2027-07-10T00:00:00Z',
  },
  {
    id: 'STL-88446',
    kind: 'settlements',
    merchant: 'Global Trade Hub',
    amount: 829000,
    fees: 24041,
    net: 804959,
    status: 'Completed',
    timestamp: '2027-07-09T00:00:00Z',
  },
  {
    id: 'STL-88445',
    kind: 'settlements',
    merchant: 'Apex Retail Solutions',
    amount: 367000,
    fees: 10643,
    net: 356357,
    status: 'Failed',
    timestamp: '2027-07-09T00:00:00Z',
  },
  {
    id: 'STL-88444',
    kind: 'settlements',
    merchant: 'Bulk Buy Supply',
    amount: 690000,
    fees: 20010,
    net: 669990,
    status: 'Processing',
    timestamp: '2027-07-08T00:00:00Z',
  },
];

function completeSamples(first: PaymentRecord[]): PaymentRecord[] {
  const statuses: PaymentStatus[] =
    first[0]?.kind === 'ledger'
      ? ['Pending', 'Completed', 'Failed', 'Refunded', 'Disputed']
      : ['Pending', 'Processing', 'Completed', 'Failed'];
  return [
    ...first,
    ...Array.from({ length: 1196 - first.length }, (_, index): PaymentRecord => {
      const number = index + 11;
      const amount = 10000 + (number % 100) * 1250;
      const fees = Math.round((amount * 29) / 1000);
      const kind = first[0]!.kind;
      return {
        id: `${kind === 'ledger' ? 'TXN' : 'STL'}-S${String(number).padStart(4, '0')}`,
        kind,
        merchant: `Sample merchant ${number}`,
        amount,
        status: statuses[index % statuses.length]!,
        timestamp: `2027-06-${String(1 + (index % 28)).padStart(2, '0')}T12:00:00Z`,
        ...(kind === 'ledger'
          ? { customer: `Sample customer ${number}`, method: 'Card' }
          : { fees, net: amount - fees }),
      };
    }),
  ];
}
export const paymentReference = {
  ledger: completeSamples(transactions),
  settlements: completeSamples(settlements),
};

export const transactionHistory = [
  ['Transaction initiated', '12 Jul 2027, 14:32:05'],
  ['Payment authorized', '12 Jul 2027, 14:32:08'],
  ['Payment captured', '12 Jul 2027, 14:32:10'],
  ['Transaction completed', '12 Jul 2027, 14:32:12'],
  ['Settlement processed', '13 Jul 2027, 09:00:00'],
] as const;

const visibleItems: PaymentRecord[] = (
  [
    {
      id: 'TXN-89481',
      customer: 'Maria Lopez',
      amount: 34200,
      method: 'Credit Card',
      status: 'Completed',
      timestamp: '2027-07-08T00:00:00Z',
    },
    {
      id: 'TXN-89482',
      customer: 'James Smith',
      amount: 27550,
      method: 'PayPal',
      status: 'Completed',
      timestamp: '2027-07-08T00:00:00Z',
    },
    {
      id: 'TXN-89483',
      customer: 'Alice Johnson',
      amount: 49000,
      method: 'Debit Card',
      status: 'Refunded',
      timestamp: '2027-07-09T00:00:00Z',
    },
    {
      id: 'TXN-89484',
      customer: 'Robert Brown',
      amount: 61075,
      method: 'Credit Card',
      status: 'Completed',
      timestamp: '2027-07-09T00:00:00Z',
    },
    {
      id: 'TXN-89485',
      customer: 'Emily Davis',
      amount: 12890,
      method: 'Bank Transfer',
      status: 'Pending',
      timestamp: '2027-07-10T00:00:00Z',
    },
    {
      id: 'TXN-89486',
      customer: 'John Wilson',
      amount: 87520,
      method: 'Credit Card',
      status: 'Completed',
      timestamp: '2027-07-10T00:00:00Z',
    },
    {
      id: 'TXN-89487',
      customer: 'Linda Martinez',
      amount: 32000,
      method: 'PayPal',
      status: 'Refunded',
      timestamp: '2027-07-10T00:00:00Z',
    },
    {
      id: 'TXN-89488',
      customer: 'Charles Taylor',
      amount: 45050,
      method: 'Debit Card',
      status: 'Completed',
      timestamp: '2027-07-11T00:00:00Z',
    },
    {
      id: 'TXN-89489',
      customer: 'Sophia Anderson',
      amount: 39000,
      method: 'Bank Transfer',
      status: 'Pending',
      timestamp: '2027-07-11T00:00:00Z',
    },
  ] satisfies Omit<PaymentRecord, 'kind' | 'merchant'>[]
).map((row) => ({ ...row, kind: 'ledger', merchant: 'Apex Retail Solutions' }));

export const settlementItems: PaymentRecord[] = [
  ...visibleItems,
  ...Array.from({ length: 14 }, (_, index): PaymentRecord => ({
    id: `TXN-I${String(index + 1).padStart(3, '0')}`,
    kind: 'ledger',
    merchant: 'Apex Retail Solutions',
    customer: `Sample settlement customer ${index + 1}`,
    amount: 10000 + index * 1000,
    method: 'Card',
    status: 'Completed',
    timestamp: '2027-07-11T12:00:00Z',
  })),
];

export const settlementHistory = [
  ['Transactions batched', '11 Jul 2027, 14:32:05'],
  ['Settlement initiated', '11 Jul 2027, 14:32:08'],
  ['Fees calculated & deducted', '11 Jul 2027, 14:32:10'],
  ['Transfer sent to bank', '11 Jul 2027, 14:32:12'],
  ['Deposit confirmed', '12 Jul 2027, 07:32:12'],
] as const;
