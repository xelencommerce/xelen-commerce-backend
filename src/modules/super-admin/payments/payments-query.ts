import { ApiError } from '../../../common/exceptions/api-error.js';
import type { PaymentsQueryDto } from './dto/payments-query.dto.js';
import {
  paymentSections,
  type PaymentRow,
  type PaymentSection,
  type RiskFlag,
} from './payments.types.js';
export function sectionOf(value: string): PaymentSection {
  if (!paymentSections.includes(value as PaymentSection))
    throw new ApiError(
      404,
      'PAYMENT_SECTION_NOT_FOUND',
      'The requested payment section was not found.',
    );
  return value as PaymentSection;
}
export function assertDate(value: string): void {
  if (
    !/^\d{4}-\d{2}-\d{2}$/.test(value) ||
    !Number.isFinite(Date.parse(value)) ||
    new Date(value).toISOString().slice(0, 10) !== value
  )
    throw new ApiError(400, 'INVALID_DATE_RANGE', 'Use valid UTC calendar dates.');
}
export function validateQuery(query: PaymentsQueryDto, risk = false): void {
  if (query.minimum !== undefined && query.maximum !== undefined && query.minimum > query.maximum)
    throw new ApiError(
      400,
      'INVALID_AMOUNT_RANGE',
      'The minimum amount must not exceed the maximum.',
    );
  for (const [start, end] of [
    [query.from, query.to],
    [query.resolvedFrom, query.resolvedTo],
  ]) {
    if (start) assertDate(start);
    if (end) assertDate(end);
    if (start && end && start > end)
      throw new ApiError(400, 'INVALID_DATE_RANGE', 'Start date must not follow end date.');
  }
  for (const value of [
    query.merchants,
    query.customers,
    query.statuses,
    query.methods,
    query.reasons,
    query.flagTypes,
    query.severities,
  ])
    if (value && value.split('|').length > 50)
      throw new ApiError(400, 'INVALID_FILTER', 'Select at most 50 values per filter.');
  if (
    risk &&
    (query.minimum !== undefined ||
      query.maximum !== undefined ||
      query.customers ||
      query.methods ||
      query.reasons ||
      query.resolvedFrom ||
      query.resolvedTo ||
      (query.sort && !['id', 'timestamp', 'merchant', 'status'].includes(query.sort)))
  )
    throw new ApiError(
      400,
      'INVALID_FILTER',
      'This filter or sort is not supported for risk flags.',
    );
  if (!risk && (query.flagTypes || query.severities))
    throw new ApiError(400, 'INVALID_FILTER', 'Risk filters cannot be applied to payment records.');
}
const values = (value: string | undefined) => value?.split('|').filter(Boolean) ?? [];
function contains(filter: string | undefined, value: string | undefined) {
  const selected = values(filter);
  return !selected.length || (value !== undefined && selected.includes(value));
}
function withinDate(value: string | undefined, from?: string, to?: string) {
  return (
    (!from && !to) ||
    (value !== undefined &&
      (!from || value.slice(0, 10) >= from) &&
      (!to || value.slice(0, 10) <= to))
  );
}
export function paymentRows(rows: readonly PaymentRow[], query: PaymentsQueryDto): PaymentRow[] {
  validateQuery(query);
  const term = query.q?.trim().toLocaleLowerCase();
  const filtered = rows.filter(
    (row) =>
      (!term ||
        [
          row.id,
          row.merchant,
          row.customer,
          row.method,
          row.status,
          row.originalTransaction,
          row.reason,
        ].some((value) => value?.toLocaleLowerCase().includes(term))) &&
      contains(query.merchants, row.merchant) &&
      contains(query.customers, row.customer) &&
      contains(query.statuses, row.status) &&
      contains(query.methods, row.method) &&
      contains(query.reasons, row.reason) &&
      (query.minimum === undefined || row.amount >= query.minimum) &&
      (query.maximum === undefined || row.amount <= query.maximum) &&
      withinDate(row.timestamp, query.from, query.to) &&
      withinDate(row.resolvedAt, query.resolvedFrom, query.resolvedTo),
  );
  if (query.sort) {
    const key = query.sort;
    filtered.sort((a, b) => {
      const av = a[key] ?? '',
        bv = b[key] ?? '';
      return (
        (query.direction === 'desc' ? -1 : 1) *
          (typeof av === 'number' && typeof bv === 'number'
            ? av - bv
            : String(av).localeCompare(String(bv))) || a.id.localeCompare(b.id)
      );
    });
  }
  return filtered;
}
export function riskRows(rows: readonly RiskFlag[], query: PaymentsQueryDto): RiskFlag[] {
  validateQuery(query, true);
  const term = query.q?.trim().toLocaleLowerCase();
  const result = rows.filter(
    (row) =>
      (!term ||
        [row.id, row.merchant, row.type, row.severity, row.trigger, row.status].some((value) =>
          value.toLocaleLowerCase().includes(term),
        )) &&
      contains(query.merchants, row.merchant) &&
      contains(query.statuses, row.status) &&
      contains(query.flagTypes, row.type) &&
      contains(query.severities, row.severity) &&
      withinDate(row.timestamp, query.from, query.to),
  );
  if (query.sort && ['id', 'timestamp', 'merchant', 'status'].includes(query.sort)) {
    const key = query.sort as 'id' | 'timestamp' | 'merchant' | 'status';
    result.sort(
      (a, b) =>
        (query.direction === 'desc' ? -1 : 1) * a[key].localeCompare(b[key]) ||
        a.id.localeCompare(b.id),
    );
  }
  return result;
}
export function paginate<T>(rows: readonly T[], query: PaymentsQueryDto) {
  const totalPages = Math.ceil(rows.length / query.pageSize);
  return {
    items: rows.slice((query.page - 1) * query.pageSize, query.page * query.pageSize),
    pagination: { page: query.page, pageSize: query.pageSize, total: rows.length, totalPages },
  };
}
export function sampleCsv(values: (string | number)[][]) {
  const quote = (value: string | number) =>
    '"' +
    String(value)
      .replace(/^[=+\-@\t\r]/, "'$&")
      .replaceAll('"', '""') +
    '"';
  return '\uFEFF' + values.map((row) => row.map(quote).join(',')).join('\r\n');
}
export function recordsCsv(rows: readonly PaymentRow[]) {
  return sampleCsv([
    [
      'Source',
      'ID',
      'Merchant',
      'Customer',
      'Amount (USD)',
      'Fees (USD)',
      'Net (USD)',
      'Payment method',
      'Status',
      'Timestamp (UTC)',
      'Original transaction',
      'Reason',
      'Initiated by',
      'Minutes pending',
      'Resolution date',
    ],
    ...rows.map((row) => [
      'Figma sample — not a financial record',
      row.id,
      row.merchant,
      row.customer ?? '',
      (row.amount / 100).toFixed(2),
      row.fees === undefined ? '' : (row.fees / 100).toFixed(2),
      row.net === undefined ? '' : (row.net / 100).toFixed(2),
      row.method ?? '',
      row.status,
      row.timestamp,
      row.originalTransaction ?? '',
      row.reason ?? '',
      row.initiatedBy ?? '',
      row.pendingMinutes ?? '',
      row.resolvedAt ?? '',
    ]),
  ]);
}
