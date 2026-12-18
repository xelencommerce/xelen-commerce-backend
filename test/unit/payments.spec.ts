import { describe, expect, test } from '@jest/globals';
import { randomBytes } from 'node:crypto';
import { SamplePaymentsSource } from '../../src/modules/super-admin/payments/sample-payments.source.js';
import { PaymentsService } from '../../src/modules/super-admin/payments/payments.service.js';
import { PaymentsQueryDto } from '../../src/modules/super-admin/payments/dto/payments-query.dto.js';
import {
  paymentRows,
  riskRows,
  recordsCsv,
  sampleCsv,
} from '../../src/modules/super-admin/payments/payments-query.js';
import { Configuration, parseEnvironment } from '../../src/config/environment.js';
import type {
  DatabaseService,
  Transaction,
} from '../../src/infrastructure/database/database.service.js';
import type { AuthenticatedUser } from '../../src/types/auth.js';
const identity: AuthenticatedUser = {
  userId: 'sample-admin',
  sessionId: 'sample-session',
  email: 'admin@example.test',
  roles: ['SUPER_ADMIN'],
  permissions: ['platform.dashboard.read'],
  mfaKind: 'TOTP',
};
function setup(mode = 'figma-sample', environment = 'test') {
  const actions: string[] = [];
  const source = new SamplePaymentsSource();
  const config = {
    values: {
      PAYMENTS_DATA_SOURCE: mode,
      NODE_ENV: environment,
      DATABASE_ENVIRONMENT: environment === 'production' ? 'production' : 'local',
    },
  } as unknown as Configuration;
  const db = {
    platform: async <T>(
      _user: AuthenticatedUser,
      action: string,
      _requestId: string,
      work: (tx: Transaction) => Promise<T>,
    ) => {
      actions.push(action);
      return work({} as Transaction);
    },
  } as DatabaseService;
  return { service: new PaymentsService(config, db, source), source, actions };
}
describe('Payments sample contracts', () => {
  test('preserves all frontend counts, amounts and independent immutable snapshots', () => {
    const source = new SamplePaymentsSource();
    const data = source.snapshot();
    expect(
      Object.fromEntries(Object.entries(data.sections).map(([key, rows]) => [key, rows.length])),
    ).toEqual({
      ledger: 1196,
      settlements: 1196,
      pending: 1196,
      refunds: 1196,
      chargebacks: 238,
      failed: 156,
    });
    expect(data.riskFlags).toHaveLength(47);
    expect(data.settlementItems).toHaveLength(23);
    expect(data.sections.failed[0]).toMatchObject({ id: 'TXN-78341', amount: 34200 });
    for (const rows of Object.values(data.sections)) {
      expect(new Set(rows.map((row) => row.id)).size).toBe(rows.length);
      expect(rows.slice(10).every((row) => row.merchant.startsWith('Sample'))).toBe(true);
    }
    data.sections.ledger[0]!.amount = 0;
    expect(source.snapshot().sections.ledger[0]!.amount).toBe(65000);
  });
  test('filters cents, customer, reason, UTC dates and stable sorting', () => {
    const snapshot = new SamplePaymentsSource().snapshot();
    const query = Object.assign(new PaymentsQueryDto(), {
      minimum: 2400,
      maximum: 40000,
      customers: 'Sarah Mitchell',
      reasons: 'Insufficient funds',
      from: '2027-07-15',
      to: '2027-07-15',
    });
    expect(paymentRows(snapshot.sections.failed, query).map((row) => row.id)).toEqual([
      'TXN-78341',
    ]);
    const riskQuery = Object.assign(new PaymentsQueryDto(), {
      merchants: 'Apex Retail Solutions|Nova Software',
      flagTypes: 'High refund rate',
      severities: 'Critical',
      from: '2027-07-15',
      to: '2027-07-15',
    });
    expect(riskRows(snapshot.riskFlags, riskQuery).map((row) => row.id)).toEqual(['FLG-9021']);
    const resolution = Object.assign(new PaymentsQueryDto(), {
      resolvedFrom: '2027-07-15',
      resolvedTo: '2027-07-15',
    });
    expect(paymentRows(snapshot.sections.chargebacks, resolution).map((row) => row.id)).toEqual([
      'CB-30122',
    ]);
    const sorted = paymentRows(
      snapshot.sections.ledger,
      Object.assign(new PaymentsQueryDto(), { sort: 'amount', direction: 'desc' }),
    );
    expect(sorted[0]!.amount).toBeGreaterThanOrEqual(sorted[1]!.amount);
  });
  test('rejects impossible dates, reversed ranges, unsupported risk filters and excessive lists', () => {
    const snapshot = new SamplePaymentsSource().snapshot();
    for (const fields of [
      { from: '2027-02-30' },
      { from: '2027-07-16', to: '2027-07-15' },
      { minimum: 20, maximum: 10 },
      { merchants: Array.from({ length: 51 }, (_, i) => String(i)).join('|') },
    ])
      expect(() =>
        paymentRows(snapshot.sections.ledger, Object.assign(new PaymentsQueryDto(), fields)),
      ).toThrow();
    expect(() =>
      riskRows(snapshot.riskFlags, Object.assign(new PaymentsQueryDto(), { minimum: 0 })),
    ).toThrow();
  });
  test('defaults to unavailable and refuses production samples without auditing fixture access', async () => {
    for (const [mode, env] of [
      ['unavailable', 'test'],
      ['figma-sample', 'production'],
    ]) {
      const { service, actions } = setup(mode, env);
      await expect(service.catalog(identity, 'request')).rejects.toMatchObject({
        code: 'PAYMENTS_SOURCE_UNAVAILABLE',
      });
      expect(actions).toHaveLength(0);
    }
    const valid = {
      DATABASE_URL: 'postgresql://xelen_app:local@localhost/xelen_test',
      JWT_ACCESS_SECRET: randomBytes(64).toString('hex'),
      JWT_REFRESH_SECRET: randomBytes(64).toString('hex'),
      TOKEN_HASH_SECRET: randomBytes(64).toString('hex'),
      MFA_ENCRYPTION_KEY: randomBytes(32).toString('base64'),
    };
    expect(parseEnvironment(valid).PAYMENTS_DATA_SOURCE).toBe('unavailable');
    expect(() =>
      parseEnvironment({ ...valid, NODE_ENV: 'production', PAYMENTS_DATA_SOURCE: 'figma-sample' }),
    ).toThrow('Figma samples');
  });
  test('audits reads and does not borrow unrelated financial details', async () => {
    const { service, actions } = setup();
    const page = await service.list(
      identity,
      'request',
      'failed',
      Object.assign(new PaymentsQueryDto(), { page: 16 }),
    );
    expect(page.items).toHaveLength(6);
    expect(page.pagination.totalPages).toBe(16);
    const original = await service.detail(identity, 'request', 'ledger', 'TXN-89453');
    expect(original.overview.netCents).toBe(33208);
    expect(original.associatedOrder?.id).toBe('ORD-8842');
    const other = await service.detail(identity, 'request', 'failed', 'TXN-78341');
    expect(other.bank).toBeNull();
    expect(other.customer?.name).toBe('Sarah Mitchell');
    expect(other.overview.feesCents).toBeNull();
    expect(other.associatedOrder).toBeNull();
    expect(actions.every((action) => action.startsWith('PLATFORM_PAYMENTS_SAMPLE_'))).toBe(true);
    await expect(service.detail(identity, 'request', 'ledger', 'missing')).rejects.toMatchObject({
      code: 'SAMPLE_RECORD_NOT_FOUND',
    });
  });
  test('validates actions and relations without modifying future reads', async () => {
    const { service } = setup();
    const preview = await service.previewRecord(identity, 'request', 'failed', 'TXN-78341', {
      action: 'cancel-retry',
    });
    expect(preview).toMatchObject({ applied: false, proposedStatus: 'No retry' });
    expect((await service.detail(identity, 'request', 'failed', 'TXN-78341')).record.status).toBe(
      'Retry scheduled',
    );
    await expect(
      service.previewRecord(identity, 'request', 'ledger', 'TXN-89453', { action: 'retry' }),
    ).rejects.toMatchObject({ code: 'SAMPLE_ACTION_NOT_SUPPORTED' });
    const refund = await service.previewRefund(identity, 'request', {
      settlementId: 'STL-88453',
      transactionId: 'TXN-89483',
      reason: 'Item not received',
      initiatedBy: 'Client',
    });
    expect(refund.applied).toBe(false);
    await expect(
      service.previewRefund(identity, 'request', {
        settlementId: 'STL-88452',
        transactionId: 'TXN-89483',
        reason: 'Item not received',
        initiatedBy: 'Client',
      }),
    ).rejects.toMatchObject({ code: 'SAMPLE_RELATION_NOT_FOUND' });
  });
  test('validates selected threshold targets and risk dismissal without persistence', async () => {
    const { service } = setup();
    expect((await service.threshold(identity, 'request')).automaticFlags).toBe(12);
    expect(
      (await service.previewThreshold(identity, 'request', { minutes: 0, applyToAll: true }))
        .proposedFlaggedIds,
    ).toHaveLength(0);
    expect(
      (
        await service.previewThreshold(identity, 'request', {
          minutes: 30,
          applyToAll: false,
          recordIds: ['TXN-88450'],
        })
      ).proposedFlaggedIds,
    ).toEqual(['TXN-88450']);
    await expect(
      service.previewThreshold(identity, 'request', {
        minutes: 30,
        applyToAll: false,
        recordIds: [],
      }),
    ).rejects.toMatchObject({ code: 'INVALID_SAMPLE_SELECTION' });
    await expect(
      service.previewThreshold(identity, 'request', {
        minutes: 30,
        applyToAll: true,
        recordIds: ['TXN-88450'],
      }),
    ).rejects.toMatchObject({ code: 'INVALID_SAMPLE_SELECTION' });
    await expect(
      service.previewDismiss(identity, 'request', 'FLG-9021', { reason: '  ' }),
    ).rejects.toMatchObject({ code: 'VALIDATION_ERROR' });
    expect(
      (await service.previewDismiss(identity, 'request', 'FLG-9021', { reason: 'Reviewed sample' }))
        .proposedStatus,
    ).toBe('Dismissed');
    expect((await service.riskDetail(identity, 'request', 'FLG-9021')).flag.status).toBe('Open');
  });
  test('keeps report figures fixed, unmeasured hours null, CSV safe and email never delivered', async () => {
    const { service, source } = setup();
    const first = await service.dailyReport(identity, 'request', '2027-07-15');
    const next = await service.dailyReport(identity, 'request', '2027-07-16');
    expect(next.kpis).toEqual(first.kpis);
    expect(next.referenceDate).toBe('2027-07-15');
    expect(next.hourly.filter((row) => row.count !== null)).toEqual([
      { hour: 12, relativeHeightPercent: 100, count: 700, isIllustrative: false },
    ]);
    const csv = await service.reportExport(identity, 'request', {
      date: '2027-07-16',
      format: 'csv',
      email: 'private@example.test',
    });
    expect(csv.emailSent).toBe(false);
    expect(csv.artifact?.content).toContain('Figma sample');
    expect(csv.artifact?.content).not.toContain('private@example.test');
    expect(csv.artifact?.content).toContain('1,245,790.40');
    const pdf = await service.reportExport(identity, 'request', {
      date: '2027-07-15',
      format: 'pdf',
    });
    expect(pdf.status).toBe('CLIENT_PRINT_REQUIRED');
    expect(pdf.artifact).toBeNull();
    expect(pdf.printModel?.kpis[0]?.value).toBe('12,847');
    expect(sampleCsv([['=SUM(A1)', '"quoted"']])).toContain("'=SUM(A1)");
    expect(recordsCsv(source.snapshot().sections.refunds.slice(0, 1))).toContain('TXN-89456');
  });
  test('prepares all four report contracts, validated selections, distinct tables and section-aware exports', async () => {
    const { service } = setup();
    expect((await service.reports(identity, 'request')).reports.every((row) => row.available)).toBe(
      true,
    );
    for (const kind of ['weekly', 'monthly', 'settlement', 'profitability']) {
      const report = await service.extendedReport(identity, 'request', kind, {
        page: 2,
        pageSize: 5,
      });
      expect(report.recalculated).toBe(false);
      expect(report.tables[0]?.pagination).toMatchObject({ page: 2, total: 156 });
    }
    const value = {
      format: 'pdf' as const,
      page: 1,
      pageSize: 10,
      merchant: 'Apex Retail Solutions',
      sections: ['gross', 'fees'],
    };
    const pdf = await service.extendedExport(identity, 'request', 'profitability', value);
    expect(pdf.emailSent).toBe(false);
    expect(pdf.printModel?.tables[0]?.items).toHaveLength(1);
    expect(pdf.printModel?.tables[0]?.items[0]).not.toHaveProperty('netCents');
    expect(pdf.printModel?.kpis.some((row) => row.title === 'Net payable')).toBe(false);
    const csv = await service.extendedExport(identity, 'request', 'monthly', {
      format: 'csv',
      page: 1,
      pageSize: 10,
      sections: ['risk'],
    });
    expect(csv.artifact?.content).toContain('Risk overview');
    expect(csv.artifact?.content).not.toContain('Financial summary');
    await expect(
      service.extendedReport(identity, 'request', 'monthly', {
        page: 1,
        pageSize: 10,
        start: '2027-07-02',
      }),
    ).rejects.toMatchObject({ code: 'INVALID_REPORT_SELECTION' });
    await expect(
      service.extendedExport(identity, 'request', 'profitability', { ...value, sections: [] }),
    ).rejects.toMatchObject({ code: 'INVALID_REPORT_SELECTION' });
    await expect(
      service.extendedExport(identity, 'request', 'weekly', { ...value, sections: [] }),
    ).rejects.toMatchObject({ code: 'INVALID_REPORT_SELECTION' });
    await expect(
      service.extendedReport(identity, 'request', 'unknown', { page: 1, pageSize: 10 }),
    ).rejects.toMatchObject({ code: 'REPORT_NOT_FOUND' });
  });
});
