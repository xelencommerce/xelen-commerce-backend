import { ApiError } from '../../../common/exceptions/api-error.js';
import { assertDate } from '../../../common/utils/sample-query.js';
import type { StoreRow, StoreSection } from './commerce.types.js';
import type { StoreQueryDto } from './dto/commerce-query.dto.js';
import { storeTableConfig } from './data/store-tables.js';
import { storeFilterDefinitions } from './data/store-filters.js';
export const filterKeys = [
  'statuses',
  'categories',
  'levels',
  'warehouses',
  'payments',
  'fulfillments',
  'shipping',
  'reasons',
  'customers',
  'locations',
] as const;
const error = (message: string) => new ApiError(400, 'INVALID_FILTER', message);
export function stockLevel(row: StoreRow) {
  return row.stock === undefined
    ? 'Not applicable'
    : row.stock === 0
      ? 'Out of Stock'
      : row.stock <= 20
        ? 'Low Stock'
        : row.stock >= 2000
          ? 'Overstock'
          : 'In Stock';
}
export function filterStoreRecords(
  section: StoreSection,
  rows: readonly StoreRow[],
  query: StoreQueryDto,
): StoreRow[] {
  const definitions = storeFilterDefinitions(section, [...rows]);
  for (const key of filterKeys) {
    const raw = query[key];
    if (raw === undefined) continue;
    const field = definitions.find((d) => d.key === key);
    if (!field) throw error('This filter is not supported for the requested section.');
    const values = raw.split('|');
    if (values.length > 50 || values.some((v) => !v || !field.options.includes(v)))
      throw error('Choose at most 50 supported exact values per filter.');
  }
  for (const [low, high] of [
    [query.minAmountCents, query.maxAmountCents],
    [query.minStock, query.maxStock],
    [query.minOrders, query.maxOrders],
  ])
    if (low !== undefined && high !== undefined && low > high)
      throw error('The minimum must not exceed the maximum.');
  if (
    (query.minAmountCents !== undefined || query.maxAmountCents !== undefined) &&
    !['catalogue', 'orders', 'customers'].includes(section)
  )
    throw error('Amount filters are not supported for this section.');
  if ((query.minStock !== undefined || query.maxStock !== undefined) && section !== 'inventory')
    throw error('Stock filters require inventory.');
  if ((query.minOrders !== undefined || query.maxOrders !== undefined) && section !== 'customers')
    throw error('Order-count filters require customers.');
  if (query.from || query.to) {
    if (!['catalogue', 'returns', 'customers'].includes(section))
      throw error('Date filters are not supported for this section.');
    if (query.from) assertDate(query.from);
    if (query.to) assertDate(query.to);
    if (query.from && query.to && query.from > query.to)
      throw error('Start date must not follow end date.');
  }
  const sorts = new Set([
    'id',
    ...storeTableConfig[section].columns.filter((c) => c.sort).map((c) => c.key),
  ]);
  if (query.sort && !sorts.has(query.sort))
    throw error('This sort is not supported for the requested section.');
  const selected = (key: (typeof filterKeys)[number], value: string | undefined) =>
    query[key] === undefined || (value !== undefined && query[key]!.split('|').includes(value));
  const term = query.q?.trim().toLowerCase();
  const result = rows.filter((row) => {
    const date = row.lastPurchase ?? row.date;
    return (
      (!term ||
        [
          row.id,
          row.title,
          row.sku,
          row.customer,
          row.variant,
          row.orderId,
          row.email,
          row.phone,
          row.location,
        ].some((value) => value?.toLowerCase().includes(term))) &&
      selected('statuses', row.status) &&
      selected('categories', row.category) &&
      selected('levels', stockLevel(row)) &&
      selected('warehouses', row.warehouse) &&
      selected('payments', row.payment) &&
      selected('fulfillments', row.fulfillment) &&
      selected('shipping', row.shipping) &&
      selected('reasons', row.reason) &&
      selected('customers', row.customer) &&
      selected('locations', row.location) &&
      (query.minAmountCents === undefined ||
        (row.amountCents !== undefined && row.amountCents >= query.minAmountCents)) &&
      (query.maxAmountCents === undefined ||
        (row.amountCents !== undefined && row.amountCents <= query.maxAmountCents)) &&
      (query.minStock === undefined || (row.stock !== undefined && row.stock >= query.minStock)) &&
      (query.maxStock === undefined || (row.stock !== undefined && row.stock <= query.maxStock)) &&
      (query.minOrders === undefined ||
        (row.orders !== undefined && row.orders >= query.minOrders)) &&
      (query.maxOrders === undefined ||
        (row.orders !== undefined && row.orders <= query.maxOrders)) &&
      (!query.from || date >= query.from) &&
      (!query.to || date <= query.to)
    );
  });
  if (query.sort) {
    const key = query.sort;
    result.sort((a, b) => {
      const left = a[key],
        right = b[key];
      return (
        (typeof left === 'number' && typeof right === 'number'
          ? left - right
          : String(left ?? '').localeCompare(String(right ?? ''), undefined, { numeric: true })) *
          (query.direction === 'desc' ? -1 : 1) || a.id.localeCompare(b.id)
      );
    });
  }
  return result;
}
export function segmentCount(
  rule: string,
  value: string,
  rows: readonly StoreRow[],
): number | null {
  if (rule === 'Purchased category') return null;
  if (rule === 'Spent over') {
    if (!/^\d+(?:\.\d{1,2})?$/.test(value))
      throw error('Spend thresholds must use USD amounts with at most two decimal places.');
    const [whole, fraction = ''] = value.split('.');
    const cents = Number(whole) * 100 + Number(fraction.padEnd(2, '0'));
    if (!Number.isSafeInteger(cents) || cents > 1000000000000)
      throw error('The spend threshold is out of range.');
    return rows.filter((row) => (row.amountCents ?? 0) > cents).length;
  }
  if (rule !== 'Inactive for' || !/^\d+$/.test(value) || Number(value) > 100000)
    throw error('Inactivity thresholds must use whole days between zero and 100,000.');
  return rows.filter(
    (row) =>
      row.lastPurchase &&
      Date.parse('2027-07-30T00:00:00Z') - Date.parse(row.lastPurchase + 'T00:00:00Z') >=
        Number(value) * 86400000,
  ).length;
}
