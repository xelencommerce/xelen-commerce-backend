import type { StockHistoryRow } from '../commerce.types.js';
export const productDescription =
  'Premium wireless Bluetooth headphones with active noise cancellation, 30-hour battery life, and a comfortable over-ear design. Compatible with all Bluetooth-enabled devices.';
export const productPriceHistory = [
  {
    id: 'price-1',
    date: '2027-09-02',
    previous: 8499,
    next: 8999,
    actor: 'Sarah Johnson',
    reason: 'Price restored',
  },
  {
    id: 'price-2',
    date: '2027-08-18',
    previous: 8999,
    next: 8499,
    actor: 'Alex Rivera',
    reason: 'Competitive adjustment',
  },
  {
    id: 'price-3',
    date: '2027-08-05',
    previous: 7999,
    next: 8999,
    actor: 'Sarah Johnson',
    reason: 'Promotion ended',
  },
  {
    id: 'price-4',
    date: '2027-07-22',
    previous: 8999,
    next: 7999,
    actor: 'Mike Chen',
    reason: 'Spring promotion',
  },
  {
    id: 'price-5',
    date: '2027-07-15',
    previous: null,
    next: 8999,
    actor: 'Sarah Johnson',
    reason: 'Initial pricing',
  },
];
export const inventoryHistory: StockHistoryRow[] = [
  {
    date: '2027-09-02',
    adjustment: 'Adjustment',
    change: -8,
    total: 245,
    actor: 'Alex Rivera',
    reason: 'Inventory audit',
  },
  {
    date: '2027-09-01',
    adjustment: 'Sale',
    change: -1,
    total: 253,
    actor: 'System',
    reason: 'Customer order #48213',
  },
  {
    date: '2027-08-30',
    adjustment: 'Reserved',
    change: -12,
    total: 254,
    actor: 'System',
    reason: 'Pending order #48190',
  },
  {
    date: '2027-08-29',
    adjustment: 'Sale',
    change: -3,
    total: 266,
    actor: 'System',
    reason: 'Customer orders',
  },
  {
    date: '2027-08-28',
    adjustment: 'Restock',
    change: 250,
    total: 269,
    actor: 'Sarah Johnson',
    reason: 'Scheduled restock',
  },
];
export const orderLineItems = [
  {
    id: 'WBH-001',
    sku: 'WBH-001',
    product: 'Wireless Bluetooth Headphones',
    variant: 'Black',
    quantity: 1,
    price: 8999,
  },
  {
    id: 'PYM-031',
    sku: 'PYM-031',
    product: 'Premium Yoga Mat',
    variant: 'Purple',
    quantity: 1,
    price: 2499,
  },
  {
    id: 'NFC-073',
    sku: 'NFC-073',
    product: 'Natural Face Cream',
    variant: '50ml',
    quantity: 1,
    price: 12999,
  },
];
export const orderTimeline = [
  ['Order placed', 'Jul 25, 2027, 10:23 AM'],
  ['Payment confirmed', 'Jul 25, 2027, 10:24 AM'],
  ['Picking', 'Jul 25, 2027, 02:15 PM'],
  ['Packed', 'Jul 26, 2027, 09:30 AM'],
  ['Dispatched', 'Jul 26, 2027, 11:45 AM'],
  ['Delivered', 'Jul 27, 2027, 03:12 PM'],
];
