import {
  extendedKind,
  reportSelection,
  extendedReportModel,
  extendedReportCsv,
} from './extended-payment-reports.js';
import type { ExtendedReportQueryDto } from './dto/payments-query.dto.js';
import type { ExtendedReportExportDto } from './dto/payments-action.dto.js';
import { Inject, Injectable } from '@nestjs/common';
import { Configuration } from '../../../config/environment.js';
import { DatabaseService } from '../../../infrastructure/database/database.service.js';
import { ApiError } from '../../../common/exceptions/api-error.js';
import type { AuthenticatedUser } from '../../../types/auth.js';
import {
  PAYMENTS_DATA_SOURCE,
  sampleMetadata,
  paymentSections,
  type PaymentSnapshot,
  type PaymentsDataSource,
  type PaymentRow,
} from './payments.types.js';
import { PaymentsQueryDto } from './dto/payments-query.dto.js';
import type {
  DailyReportExportDto,
  DismissSampleFlagDto,
  SampleRecordActionDto,
  SampleRefundDto,
  SampleThresholdDto,
} from './dto/payments-action.dto.js';
import {
  assertDate,
  paginate,
  paymentRows,
  recordsCsv,
  riskRows,
  sampleCsv,
  sectionOf,
} from './payments-query.js';
import { recordDetails, flagDetails } from './payments-details.js';
import { refundReasons } from './data/refund-reasons.js';
import {
  dailyBarHeights,
  dailyFlagSummary,
  dailyReportKpis,
  dailySettlementSummary,
  paymentReports,
  REPORT_REFERENCE_DATE,
} from './data/payment-reports.js';
@Injectable()
export class PaymentsService {
  constructor(
    private readonly config: Configuration,
    private readonly db: DatabaseService,
    @Inject(PAYMENTS_DATA_SOURCE) private readonly source: PaymentsDataSource,
  ) {}
  private async sample<T>(
    user: AuthenticatedUser,
    requestId: string,
    action: string,
    work: (snapshot: PaymentSnapshot) => T,
  ): Promise<T> {
    const env = this.config.values;
    if (
      env.PAYMENTS_DATA_SOURCE !== 'figma-sample' ||
      env.NODE_ENV === 'production' ||
      env.DATABASE_ENVIRONMENT === 'production'
    )
      throw new ApiError(
        503,
        'PAYMENTS_SOURCE_UNAVAILABLE',
        'The payment data source is not configured. Figma samples require explicit nonproduction configuration.',
      );
    return this.db.platform(user, 'PLATFORM_PAYMENTS_SAMPLE_' + action, requestId, async () =>
      work(this.source.snapshot()),
    );
  }
  private row(snapshot: PaymentSnapshot, section: string, id: string): PaymentRow {
    const kind = sectionOf(section);
    const row = snapshot.sections[kind].find((row) => row.id === id);
    if (!row)
      throw new ApiError(
        404,
        'SAMPLE_RECORD_NOT_FOUND',
        'The requested sample record was not found.',
      );
    return row;
  }
  private flag(snapshot: PaymentSnapshot, id: string) {
    const flag = snapshot.riskFlags.find((row) => row.id === id);
    if (!flag)
      throw new ApiError(404, 'SAMPLE_FLAG_NOT_FOUND', 'The requested sample flag was not found.');
    return flag;
  }
  catalog(user: AuthenticatedUser, requestId: string) {
    return this.sample(user, requestId, 'CATALOG', (snapshot) => ({
      ...sampleMetadata,
      version: 'figma-payments-2026-12-16',
      referenceToday: '2027-07-20',
      sections: paymentSections.map((section) => {
        const rows = snapshot.sections[section];
        const options = rows.slice(0, 10);
        const distinct = (key: 'merchant' | 'customer' | 'status' | 'reason' | 'method') => [
          ...new Set(
            options.map((row) => row[key]).filter((value): value is string => value !== undefined),
          ),
        ];
        return {
          section,
          total: rows.length,
          merchants: distinct('merchant'),
          customers: distinct('customer'),
          statuses: distinct('status'),
          reasons: section === 'refunds' ? [...refundReasons] : distinct('reason'),
          methods: distinct('method'),
        };
      }),
      refundReasons: [...refundReasons],
      thresholdMinutes: [0, 5, 10, 15, 30, 45, 60],
      riskTypes: [...new Set(snapshot.riskFlags.map((row) => row.type))],
      riskSeverities: ['Critical', 'High', 'Medium'],
    }));
  }
  list(user: AuthenticatedUser, requestId: string, section: string, query: PaymentsQueryDto) {
    return this.sample(user, requestId, 'LIST', (snapshot) => ({
      ...sampleMetadata,
      ...paginate(paymentRows(snapshot.sections[sectionOf(section)], query), query),
    }));
  }
  detail(user: AuthenticatedUser, requestId: string, section: string, id: string) {
    return this.sample(user, requestId, 'DETAIL', (snapshot) => ({
      ...sampleMetadata,
      ...recordDetails(this.row(snapshot, section, id), snapshot),
    }));
  }
  related(
    user: AuthenticatedUser,
    requestId: string,
    section: string,
    id: string,
    query: PaymentsQueryDto,
  ) {
    return this.sample(user, requestId, 'RELATED', (snapshot) => {
      const row = this.row(snapshot, section, id);
      const available = row.kind === 'settlements' && row.id === 'STL-88453';
      return {
        ...sampleMetadata,
        available,
        ...paginate(paymentRows(available ? snapshot.settlementItems : [], query), query),
      };
    });
  }
  exportRecords(
    user: AuthenticatedUser,
    requestId: string,
    section: string,
    query: PaymentsQueryDto,
    id?: string,
  ) {
    return this.sample(user, requestId, 'CSV_EXPORT', (snapshot) => {
      const kind = sectionOf(section);
      const rows = id
        ? [this.row(snapshot, kind, id)]
        : paymentRows(snapshot.sections[kind], query);
      return {
        ...sampleMetadata,
        fileName: `zellen-sample-${kind}${id ? '-' + id : ''}.csv`,
        contentType: 'text/csv;charset=utf-8',
        content: recordsCsv(rows),
      };
    });
  }
  threshold(user: AuthenticatedUser, requestId: string) {
    return this.sample(user, requestId, 'THRESHOLD_READ', (snapshot) => ({
      ...sampleMetadata,
      minutes: 30,
      automaticFlags: snapshot.sections.pending.filter((row) => (row.pendingMinutes ?? 0) > 30)
        .length,
      rule: 'Strictly greater than 30 minutes. Fixed example durations do not age with the clock.',
    }));
  }
  risks(user: AuthenticatedUser, requestId: string, query: PaymentsQueryDto) {
    return this.sample(user, requestId, 'RISK_LIST', (snapshot) => ({
      ...sampleMetadata,
      ...paginate(riskRows(snapshot.riskFlags, query), query),
      summary: {
        active: snapshot.riskFlags.filter((row) => row.status !== 'Dismissed').length,
        critical: snapshot.riskFlags.filter(
          (row) => row.status !== 'Dismissed' && row.severity === 'Critical',
        ).length,
        review: snapshot.riskFlags.filter((row) => row.status === 'Under review').length,
      },
    }));
  }
  riskDetail(user: AuthenticatedUser, requestId: string, id: string) {
    return this.sample(user, requestId, 'RISK_DETAIL', (snapshot) => ({
      ...sampleMetadata,
      ...flagDetails(this.flag(snapshot, id)),
    }));
  }
  riskRelated(user: AuthenticatedUser, requestId: string, id: string, query: PaymentsQueryDto) {
    return this.sample(user, requestId, 'RISK_RELATED', (snapshot) => {
      this.flag(snapshot, id);
      const available = id === 'FLG-9021';
      return {
        ...sampleMetadata,
        available,
        ...paginate(paymentRows(available ? snapshot.settlementItems : [], query), query),
      };
    });
  }
  reports(user: AuthenticatedUser, requestId: string) {
    return this.sample(user, requestId, 'REPORT_CATALOG', () => ({
      ...sampleMetadata,
      reports: paymentReports.map((report) => ({ ...report, available: true })),
    }));
  }
  private daily(date: string) {
    assertDate(date);
    return {
      ...sampleMetadata,
      selectedDate: date,
      referenceDate: REPORT_REFERENCE_DATE,
      recalculated: false as const,
      kpis: structuredClone(dailyReportKpis),
      hourly: dailyBarHeights.map((height, hour) => ({
        hour,
        relativeHeightPercent: height,
        count: hour === 12 ? 700 : null,
        isIllustrative: hour !== 12,
      })),
      settlementSummary: dailySettlementSummary.map(([label, displayValue]) => ({
        label,
        displayValue,
      })),
      flagSummary: structuredClone(dailyFlagSummary),
    };
  }
  dailyReport(user: AuthenticatedUser, requestId: string, date: string) {
    return this.sample(user, requestId, 'DAILY_REPORT', () => this.daily(date));
  }
  reportExport(user: AuthenticatedUser, requestId: string, value: DailyReportExportDto) {
    return this.sample(user, requestId, 'REPORT_EXPORT', () => {
      const report = this.daily(value.date);
      const rows = [
        ...report.kpis.map((row) => ['Overview', row.title, row.value]),
        ...report.settlementSummary.map((row) => [
          'Settlement summary',
          row.label,
          row.displayValue,
        ]),
        ...report.flagSummary.map((row) => ['Flag summary', row.type, row.count]),
      ];
      const content = sampleCsv([
        ['Source', 'Selected date', 'Reference date', 'Section', 'Metric', 'Value'],
        ...rows.map((row) => [
          'Figma sample — not a financial report',
          value.date,
          REPORT_REFERENCE_DATE,
          ...row,
        ]),
      ]);
      return {
        ...sampleMetadata,
        status: value.format === 'csv' ? 'CSV_READY' : 'CLIENT_PRINT_REQUIRED',
        emailSent: false as const,
        artifact:
          value.format === 'csv'
            ? {
                ...sampleMetadata,
                fileName: `zellen-sample-daily-report-${value.date}.csv`,
                contentType: 'text/csv;charset=utf-8',
                content,
              }
            : null,
        printModel: value.format === 'pdf' ? report : null,
        message:
          'Local sample export only. No email is queued or sent. PDF requires client-side print/Save as PDF using the render model.',
      };
    });
  }
  extendedReport(
    user: AuthenticatedUser,
    requestId: string,
    kind: string,
    query: ExtendedReportQueryDto,
  ) {
    return this.sample(user, requestId, 'EXTENDED_REPORT', () =>
      extendedReportModel(reportSelection(extendedKind(kind), query), query.page, query.pageSize),
    );
  }
  extendedExport(
    user: AuthenticatedUser,
    requestId: string,
    kind: string,
    value: ExtendedReportExportDto,
  ) {
    return this.sample(user, requestId, 'EXTENDED_REPORT_EXPORT', () => {
      const selection = reportSelection(extendedKind(kind), value, value.sections);
      return {
        ...sampleMetadata,
        status: value.format === 'csv' ? 'CSV_READY' : 'CLIENT_PRINT_REQUIRED',
        emailSent: false,
        artifact:
          value.format === 'csv'
            ? {
                ...sampleMetadata,
                fileName: `zellen-sample-${kind}-report-${selection.range.start}.csv`,
                contentType: 'text/csv;charset=utf-8',
                content: extendedReportCsv(selection),
              }
            : null,
        printModel: value.format === 'pdf' ? extendedReportModel(selection, 1, 100, true) : null,
        message:
          'Sample export only. No email or financial operation is queued. PDF requires client-side print/Save as PDF.',
      };
    });
  }
  private preview(
    action: string,
    ids: string[],
    proposedStatus: string | null = null,
    proposedFlaggedIds: string[] = [],
  ) {
    return {
      ...sampleMetadata,
      status: 'VALIDATED_PREVIEW',
      applied: false as const,
      action,
      affectedIds: ids,
      proposedStatus,
      proposedFlaggedIds,
      message:
        'Preview validated only. No payment, refund, risk record, alert setting, retry job or database record was changed.',
    };
  }
  previewRecord(
    user: AuthenticatedUser,
    requestId: string,
    section: string,
    id: string,
    value: SampleRecordActionDto,
  ) {
    return this.sample(user, requestId, 'RECORD_ACTION_PREVIEW', (snapshot) => {
      const row = this.row(snapshot, section, id);
      const valid =
        value.action === 'flag'
          ? row.kind === 'pending'
          : value.action === 'retry' || value.action === 'cancel-retry'
            ? row.kind === 'failed'
            : row.kind !== 'failed';
      if (!valid)
        throw new ApiError(
          400,
          'SAMPLE_ACTION_NOT_SUPPORTED',
          'The requested preview action is not supported for this section.',
        );
      return this.preview(
        value.action,
        [row.id],
        value.action === 'flag'
          ? 'Flagged'
          : value.action === 'retry'
            ? 'Retry scheduled'
            : value.action === 'cancel-retry'
              ? 'No retry'
              : null,
      );
    });
  }
  previewDismiss(
    user: AuthenticatedUser,
    requestId: string,
    id: string,
    value: DismissSampleFlagDto,
  ) {
    return this.sample(user, requestId, 'RISK_DISMISS_PREVIEW', (snapshot) => {
      if (!value.reason.trim() || value.reason.trim().length > 2000)
        throw new ApiError(
          400,
          'VALIDATION_ERROR',
          'Enter a dismissal reason of up to 2,000 characters.',
        );
      const flag = this.flag(snapshot, id);
      return this.preview('dismiss', [flag.id], 'Dismissed');
    });
  }
  previewRemoveFlag(user: AuthenticatedUser, requestId: string, id: string, body?: unknown) {
    return this.sample(user, requestId, 'RISK_REMOVE_PREVIEW', (snapshot) => {
      if (
        body !== undefined &&
        (!body || typeof body !== 'object' || Array.isArray(body) || Object.keys(body).length)
      )
        throw new ApiError(400, 'VALIDATION_ERROR', 'This action accepts an empty JSON body only.');
      this.flag(snapshot, id);
      return this.preview('remove', [id]);
    });
  }
  previewThreshold(user: AuthenticatedUser, requestId: string, value: SampleThresholdDto) {
    return this.sample(user, requestId, 'THRESHOLD_PREVIEW', (snapshot) => {
      const ids = value.recordIds ?? [];
      if ((value.applyToAll && ids.length) || (!value.applyToAll && !ids.length))
        throw new ApiError(
          400,
          'INVALID_SAMPLE_SELECTION',
          'Choose all payments or a nonempty explicit selection, not both.',
        );
      const targets = value.applyToAll
        ? [...snapshot.sections.pending]
        : ids.map((id) => this.row(snapshot, 'pending', id));
      return this.preview(
        'threshold',
        targets.map((row) => row.id),
        null,
        value.minutes === 0
          ? []
          : targets.filter((row) => (row.pendingMinutes ?? 0) > value.minutes).map((row) => row.id),
      );
    });
  }
  previewRefund(user: AuthenticatedUser, requestId: string, value: SampleRefundDto) {
    return this.sample(user, requestId, 'REFUND_PREVIEW', (snapshot) => {
      this.row(snapshot, 'settlements', value.settlementId);
      if (
        value.settlementId !== 'STL-88453' ||
        !snapshot.settlementItems.some((row) => row.id === value.transactionId)
      )
        throw new ApiError(
          404,
          'SAMPLE_RELATION_NOT_FOUND',
          'The selected transaction does not belong to this supplied settlement sample.',
        );
      return this.preview('refund', [value.settlementId, value.transactionId]);
    });
  }
}
