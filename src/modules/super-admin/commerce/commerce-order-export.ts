import { orderLineItems, orderTimeline } from './data/store-details.js';
import type { StoreRow } from './commerce.types.js';
import { sampleCsv as paymentCsvRows } from '../../../common/utils/sample-query.js';
const paymentMoney = (cents: number) =>
  new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(cents / 100);
export function storeOrderCsv(
  row: Pick<
    StoreRow,
    | 'id'
    | 'isReference'
    | 'customer'
    | 'amountCents'
    | 'date'
    | 'items'
    | 'payment'
    | 'fulfillment'
    | 'shipping'
  >,
  merchant: string,
): string {
  const known = row.isReference && row.id === 'ORD-2838';
  const facts: (string | number)[][] = [
    ['Overview', 'Order ID', row.id],
    ['Overview', 'Customer', row.customer ?? ''],
    ['Overview', 'Order total', row.amountCents === undefined ? '' : paymentMoney(row.amountCents)],
    ['Overview', 'Order date', row.date],
    ['Overview', 'Items', row.items ?? ''],
    ['Overview', 'Payment', row.payment ?? ''],
    ['Overview', 'Fulfillment', row.fulfillment ?? ''],
    ['Shipping', 'Status', row.shipping ?? ''],
  ];
  if (known) {
    facts.push(
      ['Shipping', 'Carrier', 'FedEx Express'],
      ['Shipping', 'Tracking number', '1Z999AA10123456784'],
      ['Shipping', 'Estimated delivery', '2027-07-28'],
      ['Shipping', 'Actual delivery', '2027-07-27'],
      ['Shipping', 'Address', '123 Oak St, Portland, OR'],
      ['Customer', 'Email', 'sarah.johnson@email.com'],
      ['Payment', 'Method', 'Visa •••• 4242'],
      ['Payment', 'Transaction', 'TXN-8847291'],
      ['Payment', 'Processor', 'Stripe'],
      ['Returns', 'Status', 'No returns filed'],
    );
    orderLineItems.forEach((item) =>
      facts.push([
        'Line items',
        item.sku,
        [item.product, item.variant, item.quantity, paymentMoney(item.price)].join(' · '),
      ]),
    );
    orderTimeline.forEach(([title, time]) => facts.push(['Timeline', title!, time!]));
  }
  return paymentCsvRows([
    ['Source', 'Merchant', 'Section', 'Field', 'Value'],
    ...facts.map((fact) => ['Figma sample — not a business record', merchant, ...fact]),
  ]);
}
