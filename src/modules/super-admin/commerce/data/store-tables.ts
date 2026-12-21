import type { StoreRow, StoreSection } from '../commerce.types.js';
export type StoreColumn = {
  key: keyof StoreRow;
  label: string;
  width?: number;
  format?: 'money' | 'badge' | 'stock' | 'number';
  sort?: boolean;
  mono?: boolean;
};
export const storeTableConfig: Record<
  StoreSection,
  { title: string; noun: string; columns: StoreColumn[] }
> = {
  customers: {
    title: 'Customer Database',
    noun: 'customers',
    columns: [
      { key: 'title', label: 'Name', width: 150 },
      { key: 'email', label: 'Email', width: 188 },
      { key: 'phone', label: 'Phone', width: 132 },
      { key: 'location', label: 'Location', width: 124 },
      { key: 'date', label: 'First purchase', width: 120 },
      { key: 'lastPurchase', label: 'Last purchase', width: 120, sort: true },
      { key: 'orders', label: 'Orders', width: 74, sort: true },
      { key: 'amountCents', label: 'Total spend', width: 96, format: 'money' },
    ],
  },
  catalogue: {
    title: 'Product Catalogue',
    noun: 'products',
    columns: [
      { key: 'title', label: 'Product name' },
      { key: 'sku', label: 'SKU', width: 88, mono: true },
      { key: 'category', label: 'Category', width: 112 },
      {
        key: 'status',
        label: 'Status',
        width: 92,
        format: 'badge',
        sort: true,
      },
      { key: 'amountCents', label: 'Price', width: 80, format: 'money' },
      { key: 'shareLink', label: 'Share link', width: 124 },
      {
        key: 'stock',
        label: 'Stock level',
        width: 128,
        format: 'stock',
        sort: true,
      },
      { key: 'date', label: 'Date created', width: 124, sort: true },
    ],
  },
  inventory: {
    title: 'Inventory Management',
    noun: 'SKUs',
    columns: [
      { key: 'title', label: 'Product name' },
      { key: 'variant', label: 'Variant', width: 148 },
      {
        key: 'stock',
        label: 'Current stock',
        width: 120,
        format: 'number',
        sort: true,
      },
      { key: 'reserved', label: 'Reserved', width: 110, format: 'number' },
      {
        key: 'available',
        label: 'Available',
        width: 110,
        format: 'number',
        sort: true,
      },
      {
        key: 'status',
        label: 'Status',
        width: 132,
        format: 'badge',
        sort: true,
      },
      { key: 'date', label: 'Last updated', width: 116 },
    ],
  },
  orders: {
    title: 'Order History',
    noun: 'orders',
    columns: [
      { key: 'id', label: 'Order ID', width: 112, mono: true },
      { key: 'customer', label: 'Customer', width: 176 },
      { key: 'date', label: 'Order date', width: 128 },
      { key: 'items', label: 'Items', width: 80 },
      {
        key: 'amountCents',
        label: 'Order value',
        width: 128,
        format: 'money',
        sort: true,
      },
      {
        key: 'payment',
        label: 'Payment',
        width: 112,
        format: 'badge',
        sort: true,
      },
      { key: 'fulfillment', label: 'Fulfillment', width: 136, format: 'badge' },
      { key: 'shipping', label: 'Shipping', width: 140, format: 'badge' },
    ],
  },
  returns: {
    title: 'Return Requests',
    noun: 'returns',
    columns: [
      { key: 'id', label: 'Return ID', width: 104, mono: true },
      { key: 'orderId', label: 'Order ID', width: 104, mono: true },
      { key: 'customer', label: 'Customer', width: 150 },
      { key: 'title', label: 'Item' },
      { key: 'reason', label: 'Reason', width: 172, sort: true },
      {
        key: 'status',
        label: 'Status',
        width: 120,
        format: 'badge',
        sort: true,
      },
      { key: 'date', label: 'Request date', width: 116 },
    ],
  },
};
