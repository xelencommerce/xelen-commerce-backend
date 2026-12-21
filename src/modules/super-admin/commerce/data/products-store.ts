import { storeCustomerRows } from './store-customers.js';
import type { StoreRow, StoreSection, StoreMerchant } from '../commerce.types.js';
import type { CommerceKpi } from '../commerce.types.js';
export const storeNames = [
  'Wireless Bluetooth Headphones',
  'Organic Cotton T-Shirt',
  'Stainless Steel Water Bottle',
  'Premium Yoga Mat',
  'Leather Laptop Sleeve',
  'Ceramic Coffee Mug Set',
  'Running Shoes Pro',
  'Natural Face Cream',
  'Bamboo Cutting Board',
  'Smart Watch Band',
];
export const storeCategories = [
  'Product',
  'Service',
  'Consultation',
  'Course',
  'Event',
  'Membership',
  'Subscription',
  'Digital Product',
  'Affiliate offer',
  'Donation',
];
export const storeSkus = [
  'WBH-001',
  'OCT-014',
  'SSB-022',
  'PYM-031',
  'LLS-045',
  'CCM-052',
  'RSP-067',
  'NFC-073',
  'BCB-088',
  'SWB-091',
];
const catalogueStatuses = [
  'Active',
  'Draft',
  'Archived',
  'Active',
  'Active',
  'Draft',
  'Active',
  'Archived',
  'Archived',
  'Draft',
];
const prices = [8999, 8999, 3499, 2499, 4999, 5999, 2999, 12999, 4200, 1999];
const stocks = [1230, 245, undefined, undefined, 245, undefined, undefined, undefined, 0, 2100];
const created = [
  '2027-07-20',
  '2027-07-19',
  '2027-07-18',
  '2027-07-18',
  '2027-07-17',
  '2027-07-17',
  '2027-07-16',
  '2027-07-15',
  '2027-07-14',
  '2027-07-12',
];
export const catalogueReference: StoreRow[] = storeNames.map((title, index) => ({
  id: storeSkus[index]!,
  kind: 'catalogue',
  title,
  sku: storeSkus[index]!,
  category: storeCategories[index]!,
  status: catalogueStatuses[index]!,
  amountCents: prices[index]!,
  ...(stocks[index] !== undefined ? { stock: stocks[index] } : {}),
  ...(index !== 2 && index !== 5 && index !== 9
    ? { shareLink: 'zln.to/' + storeSkus[index]!.toLowerCase() }
    : {}),
  date: created[index]!,
  isReference: true,
}));
const variants = [
  'Black',
  'Medium / White',
  '750ml / Silver',
  'Purple',
  '15-inch / Brown',
  'Set of 4',
  'Size 10 / Black',
  '50ml',
  'Large',
  'Silver / Medium',
];
const current = [245, 1230, 387, 8, 0, 142, 18, 176, 0, 2100],
  reserved = [12, 45, 23, 0, 0, 18, 6, 4, 0, 256];
const stockStatus = [
  'In Stock',
  'In Stock',
  'In Stock',
  'Low Stock',
  'Out of Stock',
  'In Stock',
  'Low Stock',
  'In Stock',
  'Out of Stock',
  'Overstock',
];
const updated = [
  '2027-09-02',
  '2027-09-01',
  '2027-08-31',
  '2027-08-31',
  '2027-08-30',
  '2027-08-29',
  '2027-08-28',
  '2027-08-27',
  '2027-08-26',
  '2027-08-25',
];
export const inventoryReference: StoreRow[] = storeNames.map((title, index) => ({
  id: storeSkus[index]!,
  kind: 'inventory',
  title,
  sku: storeSkus[index]!,
  category: storeCategories[index]!,
  variant: variants[index]!,
  stock: current[index]!,
  reserved: reserved[index]!,
  available: current[index]! - reserved[index]!,
  status: stockStatus[index]!,
  warehouse: 'Main Distribution Center',
  date: updated[index]!,
  isReference: true,
}));
const customers = [
  'Rachel Green',
  'James Wilson',
  'Lisa Park',
  'Tom Bradley',
  'Alex Rivera',
  'Nina Patel',
  'David Kim',
  'Emma Williams',
  'Mike Chen',
  'Sarah Johnson',
];
const values = [17998, 12999, 32796, 26747, 15998, 53494, 4999, 41250, 8999, 24497];
const items = [2, 1, 3, 2, 1, 4, 1, 3, 1, 3];
const orderDates = [
  '2027-07-28',
  '2027-07-28',
  '2027-07-27',
  '2027-07-27',
  '2027-07-27',
  '2027-07-26',
  '2027-07-26',
  '2027-07-26',
  '2027-07-25',
  '2027-07-25',
];
const fulfilment = [
  'Fulfilled',
  'Fulfilled',
  'Fulfilled',
  'Returned',
  'Unfulfilled',
  'Partial',
  'Unfulfilled',
  'Fulfilled',
  'Fulfilled',
  'Fulfilled',
];
const shipping = [
  'In Transit',
  'Shipped',
  'Delivered',
  'Returned',
  'Processing',
  'Shipped',
  'Not Shipped',
  'Delivered',
  'Delivered',
  'Delivered',
];
export const orderReference: StoreRow[] = customers.map((customer, index) => ({
  id: 'ORD-' + (2847 - index),
  kind: 'orders',
  title: 'ORD-' + (2847 - index),
  customer,
  items: items[index]!,
  amountCents: values[index]!,
  payment: index === 3 ? 'Refunded' : index === 6 ? 'Pending' : 'Paid',
  fulfillment: fulfilment[index]!,
  shipping: shipping[index]!,
  status: fulfilment[index]!,
  date: orderDates[index]!,
  isReference: true,
}));
export const storeMerchants: StoreMerchant[] = [
  { id: 'giant-supply', name: 'Giant Supply Co.', products: 1196 },
  {
    id: 'apex-retail',
    name: 'Apex Retail Solutions',
    products: 1196,
    logo: 'shop',
  },
  { id: 'popshop', name: 'Popshop', products: 6393, logo: 'popshop' },
  {
    id: 'apex-store',
    name: 'Apex Retail Solutions',
    products: 4124,
    logo: 'store',
  },
  {
    id: 'apex-shopping',
    name: 'Apex Retail Solutions',
    products: 559,
    logo: 'shopping',
  },
  {
    id: 'apex-smart',
    name: 'Apex Retail Solutions',
    products: 1285,
    logo: 'smart',
  },
];
export const inventoryKpis: CommerceKpi[] = [
  {
    title: 'Total SKUs',
    value: '1,847',
    tag: '+4.1%',
    direction: 'up',
    tone: 'positive',
    description: 'Up 4.1% vs last month',
  },
  {
    title: 'Low Stock Items',
    value: '23',
    tag: '+3',
    direction: 'up',
    tone: 'positive',
    description: '3 more than last week',
  },
  {
    title: 'Out of Stock',
    value: '7',
    tag: '-2',
    direction: 'down',
    tone: 'negative',
    description: '2 fewer than last week',
  },
  {
    title: 'Total Stock Value',
    value: '$2.4M',
    tag: '+6.2%',
    direction: 'up',
    tone: 'positive',
    description: 'Up 6.2% vs last month',
  },
];
export const productDetailKpis: CommerceKpi[] = [
  {
    title: 'Total Units Sold',
    value: '1,247',
    tag: '+12%',
    direction: 'up',
    tone: 'positive',
    description: 'Up 12% vs last month',
  },
  {
    title: 'Revenue Generated',
    value: '$12,143',
    tag: '+8.4%',
    direction: 'up',
    tone: 'positive',
    description: 'Up 8.4% vs last month',
  },
  {
    title: 'Return Rate',
    value: '3.2%',
    tag: '-0.6%',
    direction: 'down',
    tone: 'negative',
    description: 'Down 0.6% vs last month',
  },
  {
    title: 'Purchase Rate',
    value: '4.8%',
    tag: '+0.9%',
    direction: 'up',
    tone: 'positive',
    description: 'Up 0.9% vs last month',
  },
];
export const orderKpis: CommerceKpi[] = [
  {
    title: 'Total Orders',
    value: '2,847',
    tag: '+5.2%',
    direction: 'up',
    tone: 'positive',
    description: 'Up 5.2% vs last month',
  },
  {
    title: 'Pending',
    value: '156',
    tag: '+12',
    direction: 'up',
    tone: 'negative',
    description: '12 more than last week',
  },
  {
    title: 'Fulfilled',
    value: '2,412',
    tag: '+4.8%',
    direction: 'up',
    tone: 'positive',
    description: 'Up 4.8% vs last month',
  },
  {
    title: 'Total Revenue',
    value: '$847K',
    tag: '+9.1%',
    direction: 'up',
    tone: 'positive',
    description: 'Up 9.1% vs last month',
  },
];
export const storeSectionLabels: Record<StoreSection, string> = {
  catalogue: 'Product Catalogue',
  inventory: 'Inventory',
  orders: 'Orders',
  returns: 'Returns',
  customers: 'Customer Database',
};
const returnOrders = [
  'ORD-2841',
  'ORD-2838',
  'ORD-2835',
  'ORD-2830',
  'ORD-2827',
  'ORD-2824',
  'ORD-2820',
  'ORD-2818',
  'ORD-2815',
  'ORD-2810',
];
const returnCustomers = [
  'Rachel Green',
  'Sarah Johnson',
  'Lisa Park',
  'Tom Bradley',
  'Alex Rivera',
  'Nina Patel',
  'David Kim',
  'Emma Williams',
  'Mike Chen',
  'Sarah Johnson',
];
const returnItems = [
  'Running Shoes Pro',
  'Wireless Bluetooth Headphones',
  'Organic Cotton T-Shirt',
  'Stainless Steel Water Bottle',
  'Wireless Bluetooth Headphones',
  'Natural Face Cream',
  'Leather Laptop Sleeve',
  'Ceramic Coffee Mug Set',
  'Smart Watch Band',
  'Bamboo Cutting Board',
];
const reasons = [
  'Wrong size',
  'Defective',
  'Not as described',
  'Changed mind',
  'Defective',
  'Allergic reaction',
  'Wrong color',
  'Arrived damaged',
  'Not compatible',
  'Wrong item sent',
];
const returnStatuses = [
  'Requested',
  'Requested',
  'Requested',
  'Rejected',
  'Refunded',
  'Approved',
  'Requested',
  'Approved',
  'Requested',
  'Approved',
];
export const returnReference: StoreRow[] = returnItems.map((title, index) => ({
  id: 'RTN-' + String(342 - index).padStart(4, '0'),
  kind: 'returns',
  title,
  orderId: returnOrders[index]!,
  customer: returnCustomers[index]!,
  reason: reasons[index]!,
  status: returnStatuses[index]!,
  date: '2027-07-' + (30 - index),
  isReference: true,
}));
export const returnKpis: CommerceKpi[] = [
  {
    title: 'Total Returns',
    value: '342',
    tag: '+3.4%',
    direction: 'up',
    tone: 'negative',
    description: 'Up 3.4% vs last month',
  },
  {
    title: 'Requested',
    value: '47',
    tag: '+8',
    direction: 'up',
    tone: 'negative',
    description: '8 more than last week',
  },
  {
    title: 'Approved',
    value: '189',
    tag: '+6.1%',
    direction: 'up',
    tone: 'positive',
    description: 'Up 6.1% vs last month',
  },
  {
    title: 'Refunded',
    value: '$28.4K',
    tag: '-2.3%',
    direction: 'down',
    tone: 'positive',
    description: 'Down 2.3% vs last month',
  },
];
const reference: Record<Exclude<StoreSection, 'customers'>, StoreRow[]> = {
  catalogue: catalogueReference,
  inventory: inventoryReference,
  orders: orderReference,
  returns: returnReference,
};
export function storeSampleRows(section: StoreSection, merchant: StoreMerchant): StoreRow[] {
  if (section === 'customers') return storeCustomerRows(merchant);
  const first = reference[section];
  const defaultStore = merchant.id === 'giant-supply';
  const count =
    section === 'catalogue'
      ? merchant.products
      : section === 'inventory'
        ? 1847
        : section === 'orders'
          ? 2847
          : 342;
  return Array.from({ length: count }, (_, index) => {
    const base = first[index % first.length]!;
    if (defaultStore && index < first.length) return { ...base };
    const label =
      'Sample ' +
      (section === 'catalogue' || section === 'inventory' ? 'product' : 'customer') +
      ' ' +
      (index + 1);
    const row: StoreRow = {
      ...base,
      id: `SAMPLE-${merchant.id}-${section}-${index + 1}`,
      title: section === 'orders' ? `SAMPLE-ORD-${index + 1}` : label,
      isReference: false,
    };
    if (base.customer) row.customer = label;
    if (base.sku) row.sku = `SAMPLE-${index + 1}`;
    delete row.shareLink;
    if (section === 'returns') delete row.orderId;
    return row;
  });
}
