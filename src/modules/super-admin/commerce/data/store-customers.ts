import type { StoreRow, StoreMerchant } from '../commerce.types.js';
import type { CommerceKpi } from '../commerce.types.js';
import type { CommerceMessage } from '../commerce.types.js';
// Store-specific Figma snapshots. These IDs are not backend customer identifiers.
const names = [
  'Sarah Johnson',
  'Mike Chen',
  'Emma Williams',
  'Alex Rivera',
  'Lisa Park',
  'Nina Patel',
  'David Kim',
  'Rachel Green',
  'Tom Bradley',
  'James Wilson',
];
const emails = [
  'sarah.johnson@email.com',
  'mike.chen@email.com',
  'emma.w@email.com',
  'alex.r@email.com',
  'lisa.park@email.com',
  'nina.p@email.com',
  'david.k@email.com',
  'rachel.g@email.com',
  'tom.b@email.com',
  'james.w@email.com',
];
const phones = [
  '(917) 339-6416',
  '(503) 338-2573',
  '(602) 309-9604',
  '(843) 461-5941',
  '(214) 390-8650',
  '(256) 289-9707',
  '(830) 556-6651',
  '(907) 248-8330',
  '(617) 623-2338',
  '(347) 438-7215',
];
const cities = [
  'Portland, OR',
  'Seattle, WA',
  'Austin, TX',
  'Denver, CO',
  'Chicago, IL',
  'Miami, FL',
  'San Jose, CA',
  'Boston, MA',
  'Nashville, TN',
  'Phoenix, AZ',
];
const first = [
  '2026-01-12',
  '2026-03-05',
  '2026-06-18',
  '2026-02-22',
  '2025-09-10',
  '2026-11-30',
  '2026-04-14',
  '2026-07-01',
  '2026-08-19',
  '2025-12-03',
];
const last = [25, 25, 27, 20, 26, 22, 24, 18, 15, 28];
const orders = [12, 8, 5, 3, 15, 2, 7, 4, 6, 9];
const spend = [184723, 92345, 61290, 34567, 245680, 17850, 89133, 53420, 75690, 123456];
export function storeCustomerRows(merchant: StoreMerchant): StoreRow[] {
  return Array.from({ length: 1456 }, (_, i) => {
    const index = i % names.length;
    const reference = merchant.id === 'giant-supply' && i < names.length;
    return {
      id: reference ? `CUS-${10482 + i}` : `SAMPLE-${merchant.id}-customer-${i + 1}`,
      kind: 'customers',
      title: reference ? names[index]! : `Sample customer ${i + 1}`,
      status: 'Active',
      date: first[index]!,
      lastPurchase: `2027-07-${last[index]}`,
      email: reference ? emails[index]! : `sample-${i + 1}@example.invalid`,
      phone: reference ? phones[index]! : 'Not supplied',
      location: cities[index]!,
      orders: orders[index]!,
      amountCents: spend[index]!,
      isReference: reference,
    };
  });
}
export const storeCustomerKpis: CommerceKpi[] = [
  {
    title: 'Total Customers',
    value: '1,456',
    tag: '+3.8%',
    direction: 'up',
    tone: 'positive',
    description: 'Up 3.8% vs last month',
  },
  {
    title: 'Active (30d)',
    value: '892',
    tag: '+5.6%',
    direction: 'up',
    tone: 'positive',
    description: 'Up 5.6% vs last month',
  },
  {
    title: 'Avg. Orders',
    value: '4.2',
    tag: '+0.3',
    direction: 'up',
    tone: 'positive',
    description: 'Per customer, all time',
  },
  {
    title: 'Avg. Spend',
    value: '$312',
    tag: '+4.1%',
    direction: 'up',
    tone: 'positive',
    description: 'Up 4.1% vs last month',
  },
];
export const storeCustomerPurchases = [
  {
    id: 'ORD-2838',
    date: '2027-07-25',
    items: 3,
    cents: 24497,
    status: 'Delivered',
  },
  {
    id: 'ORD-2801',
    date: '2027-07-08',
    items: 1,
    cents: 8999,
    status: 'Delivered',
  },
  {
    id: 'ORD-2744',
    date: '2027-06-21',
    items: 2,
    cents: 16750,
    status: 'Returned',
  },
  {
    id: 'ORD-2690',
    date: '2027-06-02',
    items: 4,
    cents: 31200,
    status: 'Delivered',
  },
  {
    id: 'ORD-2615',
    date: '2027-05-14',
    items: 1,
    cents: 5499,
    status: 'Delivered',
  },
];
export const storeCustomerNotes = [
  {
    id: 'reference-note-1',
    text: 'VIP customer — prefers eco-friendly packaging. Approved for early access to new product launches. Contacted about the loyalty upgrade on Jul 15, 2027.',
    author: 'Olaf Rivera',
    date: 'Jul 15, 2027',
  },
  {
    id: 'reference-note-2',
    text: 'Asked to be notified when the sage green T-shirt restocks in size M. Prefers Instagram DMs over email.',
    author: 'Olaf Rivera',
    date: 'Jun 30, 2027',
  },
];
export const storeCustomerMessages: CommerceMessage[] = [
  {
    id: '1',
    author: 'Sarah Johnson',
    text: 'Hi! I saw your Organic Cotton T-Shirt on Instagram. Do you have it in sage green?',
    time: '10:23 AM, Jul 28',
    outgoing: false,
  },
  {
    id: '2',
    author: 'Giant Supply Co.',
    text: 'Hi Sarah! Yes, we have the sage green in stock. Would you like me to send you some photos?',
    time: '10:25 AM',
    outgoing: true,
  },
  {
    id: '3',
    author: 'Sarah Johnson',
    text: 'Yes please! Also, what sizes are available?',
    time: '10:26 AM, Jul 28',
    outgoing: false,
  },
  {
    id: '4',
    author: 'Giant Supply Co.',
    text: 'We have S, M, L and XL in sage green. I’ll send photos right away!',
    time: '10:28 AM',
    outgoing: true,
  },
  // Only the four completely visible source messages are transcribed.
];
export const storeCustomerInternalNotes: CommerceMessage[] = [
  {
    id: '1',
    author: 'Olaf Rivera · Admin',
    text: 'Customer is asking about a size exchange on ORD-2838. Check if we have M in sage green before responding.',
    time: 'Jul 28, 2027 · 10:15 AM',
    outgoing: false,
  },
  {
    id: '2',
    author: 'Olaf Rivera · Admin',
    text: 'Size M is available. I’ve prepared a return label — go ahead and offer the exchange.',
    time: 'Jul 28, 2027 · 10:20 AM',
    outgoing: false,
  },
];
