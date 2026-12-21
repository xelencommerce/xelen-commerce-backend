import { storeCategories } from './products-store.js';
import type { StoreFilterKey, StoreRow, StoreSection } from '../commerce.types.js';
export type StoreFilterDefinition = {
  key: StoreFilterKey;
  label: string;
  placeholder: string;
  options: string[];
};
export function storeFilterDefinitions(
  section: StoreSection,
  rows: StoreRow[],
): StoreFilterDefinition[] {
  const unique = (key: keyof StoreRow) => [
    ...new Set(
      rows.map((row) => row[key]).filter((value): value is string => typeof value === 'string'),
    ),
  ];
  if (section === 'customers')
    return [
      {
        key: 'locations',
        label: 'Location',
        placeholder: 'All Locations',
        options: unique('location'),
      },
    ];
  if (section === 'orders')
    return [
      {
        key: 'payments',
        label: 'Payment Status',
        placeholder: 'All Statuses',
        options: ['Paid', 'Pending', 'Refunded'],
      },
      {
        key: 'fulfillments',
        label: 'Fulfillment Status',
        placeholder: 'All Statuses',
        options: ['Fulfilled', 'Unfulfilled', 'Partial', 'Returned'],
      },
      {
        key: 'shipping',
        label: 'Shipping Status',
        placeholder: 'All Statuses',
        options: ['In Transit', 'Shipped', 'Delivered', 'Returned', 'Processing', 'Not Shipped'],
      },
    ];
  if (section === 'returns')
    return [
      {
        key: 'statuses',
        label: 'Return Status',
        placeholder: 'All Statuses',
        options: ['Requested', 'Approved', 'Refunded', 'Rejected'],
      },
      {
        key: 'reasons',
        label: 'Return Reason',
        placeholder: 'All Reasons',
        options: unique('reason'),
      },
      {
        key: 'customers',
        label: 'Customer',
        placeholder: 'All Customers',
        options: unique('customer'),
      },
    ];
  return [
    {
      key: section === 'inventory' ? 'levels' : 'statuses',
      label: section === 'inventory' ? 'Stock Status' : 'Status',
      placeholder: 'All Statuses',
      options:
        section === 'inventory'
          ? ['In Stock', 'Low Stock', 'Out of Stock', 'Overstock']
          : ['Active', 'Draft', 'Archived'],
    },
    {
      key: 'categories',
      label: 'Category',
      placeholder: 'All Categories',
      options: storeCategories,
    },
    section === 'inventory'
      ? {
          key: 'warehouses',
          label: 'Warehouse',
          placeholder: 'All Warehouses',
          options: unique('warehouse'),
        }
      : {
          key: 'levels',
          label: 'Stock Level',
          placeholder: 'All Levels',
          options: ['In Stock', 'Low Stock', 'Out of Stock', 'Overstock', 'Not applicable'],
        },
  ];
}
