import { ApiError } from '../exceptions/api-error.js';
export function assertDate(value: string): void {
  if (
    !/^\d{4}-\d{2}-\d{2}$/.test(value) ||
    !Number.isFinite(Date.parse(value)) ||
    new Date(value).toISOString().slice(0, 10) !== value
  )
    throw new ApiError(400, 'INVALID_DATE_RANGE', 'Use valid UTC calendar dates.');
}

export function paginate<T>(rows: readonly T[], query: { page: number; pageSize: number }) {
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
