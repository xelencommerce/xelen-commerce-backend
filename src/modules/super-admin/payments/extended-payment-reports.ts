import {
  reportDefaults,
  reportSectionOptions,
  extendedReportKpis,
  extendedReportTables,
  monthlyFinancialLegend,
  monthlyFinancialStats,
  monthlyRiskStats,
  monthlySettlementStats,
  weeklyFlags,
} from './data/extended-payment-reports.js';
import { reportTableConfig } from './data/report-table-config.js';
import type {
  ExtendedReportKind,
  ReportRange,
  ReportSelection,
  ReportRow,
} from './report-types.js';
import { assertDate, sampleCsv } from './payments-query.js';
import { ApiError } from '../../../common/exceptions/api-error.js';
import type { ExtendedReportQueryDto } from './dto/payments-query.dto.js';
import { sampleMetadata } from './payments.types.js';
import { reportDefaultSections } from './data/extended-payment-reports.js';
const paymentCsvRows = sampleCsv;
const paymentMoney = (cents: number) =>
  new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(cents / 100);
const paymentDate = (date: string) =>
  new Date(date + 'T00:00:00Z').toLocaleDateString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  });
function validRange(range: ReportRange) {
  try {
    assertDate(range.start);
    assertDate(range.end);
    return range.start <= range.end;
  } catch {
    return false;
  }
}
export function monthRange(value: string): ReportRange | null {
  if (!/^\d{4}-\d{2}$/.test(value)) return null;
  const start = value + '-01';
  const date = new Date(start + 'T00:00:00Z');
  if (!Number.isFinite(date.valueOf()) || date.toISOString().slice(0, 10) !== start) return null;
  const lastDay = new Date(date);
  lastDay.setUTCMonth(date.getUTCMonth() + 1, 0);
  const end = lastDay.toISOString().slice(0, 10);
  return { start, end };
}
export function validReportSelection(value: ReportSelection): boolean {
  return (
    validRange(value.range) &&
    (!reportSectionOptions[value.kind as ExtendedReportKind]?.length ||
      (value.sections.length > 0 &&
        value.sections.every((section) =>
          reportSectionOptions[value.kind as ExtendedReportKind].some(
            (option) => option.id === section,
          ),
        )))
  );
}
function value(row: ReportRow, key: keyof ReportRow) {
  const val = row[key];
  return val === undefined
    ? ''
    : typeof val === 'number' && key.endsWith('Cents')
      ? paymentMoney(val)
      : key === 'date'
        ? paymentDate(String(val))
        : String(val);
}
export function extendedReportCsv(selection: ReportSelection) {
  const kind = selection.kind as ExtendedReportKind;
  const rows: (string | number)[][] = [
    [
      'Source',
      'Report',
      'Selected start',
      'Selected end',
      'Reference start',
      'Reference end',
      'Section',
      'Metric',
      'Value',
    ],
  ];
  const add = (section: string, metric: string, val: string | number) =>
    rows.push([
      'Figma sample — not a financial report',
      kind,
      selection.range.start,
      selection.range.end,
      reportDefaults[kind].start,
      reportDefaults[kind].end,
      section,
      metric,
      val,
    ]);
  selectedReportKpis(selection).forEach((item) => add('Overview', item.title, item.value));
  const tables =
    kind === 'weekly'
      ? (['weekly-revenue', 'weekly-top'] as const)
      : kind === 'monthly'
        ? selection.sections.includes('profitability')
          ? (['monthly-ranking'] as const)
          : []
        : kind === 'settlement'
          ? (['settlement-history'] as const)
          : (['profitability'] as const);
  if (kind === 'weekly') {
    [
      ['Total Refunds Initiated', '184'],
      ['Refund Total Volume', '$47,230.00'],
      ['Total Chargebacks Dispute', '36'],
      ['Chargeback Volume', '$12,450.00'],
      ['Avg Resolution Time', '2.3 days'],
    ].forEach(([key, val]) => add('Refund & Chargeback Rates', key!, val!));
    weeklyFlags.forEach((flag) =>
      add(
        'New flags',
        flag.merchant,
        [flag.severity, flag.description, flag.age].filter(Boolean).join(' · '),
      ),
    );
  }
  if (kind === 'monthly') {
    if (selection.sections.includes('financial')) {
      monthlyFinancialLegend.forEach((item) => add('Financial summary', item.label, item.value));
      monthlyFinancialStats.forEach((item) => add('Financial summary', item.title, item.value));
    }
    if (selection.sections.includes('risk'))
      monthlyRiskStats.forEach((item) => add('Risk overview', item.title, item.value));
    if (selection.sections.includes('settlements'))
      monthlySettlementStats.forEach((item) => add('Settlement totals', item.title, item.value));
  }
  for (const table of tables) {
    const config = reportTableConfig[table];
    const columns = config.columns.filter(
      (col) =>
        kind !== 'profitability' ||
        !['grossCents', 'platformFeeCents', 'processingFeeCents', 'netCents', 'margin'].includes(
          col.key,
        ) ||
        selection.sections.includes(
          col.key === 'grossCents' ? 'gross' : col.key === 'netCents' ? 'net' : 'fees',
        ),
    );
    for (const row of extendedReportTables[table].filter(
      (row) => !selection.merchant || row.merchant === selection.merchant,
    ))
      for (const col of columns)
        add(config.title, row.merchant + ' · ' + col.label, value(row, col.key));
  }
  return paymentCsvRows(rows);
}

// Optional export sections govern their corresponding overview metrics too.
export function selectedReportKpis(selection: ReportSelection) {
  if (selection.kind === 'daily') return [];
  return extendedReportKpis[selection.kind].filter((_item, index) => {
    if (selection.kind === 'profitability')
      return selection.sections.includes(index === 0 ? 'gross' : index === 2 ? 'net' : 'fees');
    if (selection.kind === 'monthly')
      return selection.sections.includes(
        index === 1 ? 'settlements' : index === 3 ? 'risk' : 'financial',
      );
    return true;
  });
}

export const extendedReportKinds = ['weekly', 'monthly', 'settlement', 'profitability'] as const;
export function extendedKind(value: string): ExtendedReportKind {
  if (!extendedReportKinds.includes(value as ExtendedReportKind))
    throw new ApiError(404, 'REPORT_NOT_FOUND', 'The requested report was not found.');
  return value as ExtendedReportKind;
}
export function reportSelection(
  kind: ExtendedReportKind,
  query: ExtendedReportQueryDto,
  sections?: string[],
): ReportSelection {
  const range = {
    start: query.start ?? reportDefaults[kind].start,
    end: query.end ?? reportDefaults[kind].end,
  };
  const selection = {
    kind,
    range,
    merchant: query.merchant ?? '',
    sections: sections ?? reportDefaultSections[kind],
  };
  if (!validReportSelection(selection))
    throw new ApiError(400, 'INVALID_REPORT_SELECTION', 'Select valid dates and report sections.');
  if (kind === 'monthly') {
    const expected = monthRange(range.start.slice(0, 7));
    if (!expected || range.start !== expected.start || range.end !== expected.end)
      throw new ApiError(
        400,
        'INVALID_REPORT_SELECTION',
        'Monthly reports require a complete UTC calendar month.',
      );
  }
  if (selection.merchant && !['settlement', 'profitability'].includes(kind))
    throw new ApiError(
      400,
      'INVALID_REPORT_SELECTION',
      'This report does not support merchant selection.',
    );
  const table = kind === 'settlement' ? 'settlement-history' : 'profitability';
  if (
    selection.merchant &&
    !extendedReportTables[table].some((row) => row.merchant === selection.merchant)
  )
    throw new ApiError(400, 'INVALID_REPORT_SELECTION', 'Select a known sample merchant.');
  if (!reportSectionOptions[kind].length && selection.sections.length)
    throw new ApiError(400, 'INVALID_REPORT_SELECTION', 'This report has no optional sections.');
  return selection;
}
export function extendedReportModel(
  selection: ReportSelection,
  page = 1,
  pageSize = 10,
  print = false,
) {
  const kind = extendedKind(selection.kind);
  const ids =
    kind === 'weekly'
      ? (['weekly-revenue', 'weekly-top'] as const)
      : kind === 'monthly'
        ? selection.sections.includes('profitability')
          ? (['monthly-ranking'] as const)
          : []
        : kind === 'settlement'
          ? (['settlement-history'] as const)
          : (['profitability'] as const);
  const tables = ids.map((id) => {
    const config = reportTableConfig[id];
    const columns = config.columns.filter(
      (col) =>
        kind !== 'profitability' ||
        !['grossCents', 'platformFeeCents', 'processingFeeCents', 'netCents', 'margin'].includes(
          col.key,
        ) ||
        selection.sections.includes(
          col.key === 'grossCents' ? 'gross' : col.key === 'netCents' ? 'net' : 'fees',
        ),
    );
    const rows = extendedReportTables[id].filter(
      (row) => !selection.merchant || row.merchant === selection.merchant,
    );
    const total = rows.length,
      pages = Math.max(1, Math.ceil(total / pageSize)),
      current = Math.min(page, pages);
    return {
      id,
      title: config.title,
      columns,
      items: (print ? rows : rows.slice((current - 1) * pageSize, current * pageSize)).map((row) =>
        Object.fromEntries([['id', row.id], ...columns.map((col) => [col.key, row[col.key]])]),
      ),
      pagination: {
        page: print ? 1 : current,
        pageSize: print ? total : pageSize,
        total,
        totalPages: print ? 1 : pages,
      },
    };
  });
  return {
    ...sampleMetadata,
    kind,
    selectedRange: selection.range,
    referenceRange: reportDefaults[kind],
    recalculated: false,
    merchant: selection.merchant || null,
    sections: selection.sections,
    kpis: selectedReportKpis(selection),
    tables,
    weeklySummary:
      kind === 'weekly'
        ? {
            flags: weeklyFlags,
            refunds: {
              initiated: 184,
              volumeCents: 4723000,
              chargebacks: 36,
              chargebackVolumeCents: 1245000,
              averageResolutionDays: 2.3,
            },
          }
        : null,
    financialSummary:
      kind === 'monthly' && selection.sections.includes('financial')
        ? {
            legend: monthlyFinancialLegend,
            stats: monthlyFinancialStats,
            netPayableLabel: '94.6%',
            chartGeometryIllustrative: true,
          }
        : null,
    riskOverview:
      kind === 'monthly' && selection.sections.includes('risk') ? monthlyRiskStats : null,
    settlementTotals:
      kind === 'monthly' && selection.sections.includes('settlements')
        ? monthlySettlementStats
        : null,
  };
}
