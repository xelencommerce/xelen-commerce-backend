import 'reflect-metadata';
import { describe, expect, test } from '@jest/globals';
import { randomBytes } from 'node:crypto';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { SampleCommerceSource } from '../../src/modules/super-admin/commerce/commerce.source.js';
import { CommerceSampleAccess } from '../../src/modules/super-admin/commerce/commerce-access.service.js';
import { ProductsStoreService } from '../../src/modules/super-admin/commerce/products-store.service.js';
import { SubscriptionsService } from '../../src/modules/super-admin/commerce/subscriptions.service.js';
import {
  StoreQueryDto,
  StoreDetailQueryDto,
  StoreHistoryQueryDto,
  CommercePageDto,
  StoreConversationQueryDto,
  StoreExportQueryDto,
  SubscriptionQueryDto,
  CustomerPurchasesQueryDto,
} from '../../src/modules/super-admin/commerce/dto/commerce-query.dto.js';
import {
  StockPreviewDto,
  TextPreviewDto,
  SegmentsPreviewDto,
} from '../../src/modules/super-admin/commerce/dto/commerce-actions.dto.js';
import {
  filterStoreRecords,
  segmentCount,
} from '../../src/modules/super-admin/commerce/commerce-query.js';
import { sampleCsv } from '../../src/common/utils/sample-query.js';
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
const store = 'giant-supply';
function setup(mode = 'figma-sample', node = 'test', database = 'local') {
  const actions: string[] = [];
  const source = new SampleCommerceSource();
  let deny = false;
  const config = {
    values: { COMMERCE_DATA_SOURCE: mode, NODE_ENV: node, DATABASE_ENVIRONMENT: database },
  } as unknown as Configuration;
  const db = {
    platform: async <T>(
      _user: AuthenticatedUser,
      action: string,
      _request: string,
      work: (tx: Transaction) => Promise<T>,
    ) => {
      if (deny) throw new Error('Fresh database authorization rejected');
      actions.push(action);
      return work({} as Transaction);
    },
  } as DatabaseService;
  const access = new CommerceSampleAccess(config, db, source);
  return {
    source,
    actions,
    products: new ProductsStoreService(access),
    subscriptions: new SubscriptionsService(access),
    deny: () => {
      deny = true;
    },
  };
}
describe('Products & Store / subscriptions API contracts', () => {
  test('preserves every list count, independent snapshot and merchant sample scope', () => {
    const source = new SampleCommerceSource();
    expect(source.stores()).toHaveLength(6);
    for (const [section, total] of [
      ['catalogue', 1196],
      ['inventory', 1847],
      ['orders', 2847],
      ['returns', 342],
      ['customers', 1456],
    ] as const) {
      const rows = source.rows(store, section);
      expect(rows).toHaveLength(total);
      expect(new Set(rows.map((r) => r.id)).size).toBe(total);
      expect(rows[10]!.isReference).toBe(false);
    }
    const rows = source.rows(store, 'customers');
    expect(rows[0]).toMatchObject({ id: 'CUS-10482', title: 'Sarah Johnson', amountCents: 184723 });
    rows[0]!.title = 'Changed';
    expect(source.rows(store, 'customers')[0]!.title).toBe('Sarah Johnson');
    expect(source.rows('popshop', 'customers')[0]).toMatchObject({
      title: 'Sample customer 1',
      isReference: false,
    });
    expect(() => source.detail('popshop', 'customers', 'CUS-10482')).toThrow('not found');
  });
  test('filters supported fields, exact cents, whole quantities, purchase dates and stable sorting', () => {
    const source = new SampleCommerceSource();
    const customer = Object.assign(new StoreQueryDto(), {
      q: 'sarah.johnson',
      locations: 'Portland, OR',
      minOrders: 5,
      minAmountCents: 184723,
      maxAmountCents: 184723,
      from: '2027-07-25',
      to: '2027-07-25',
    });
    expect(
      filterStoreRecords('customers', source.rows(store, 'customers'), customer).map((r) => r.id),
    ).toEqual(['CUS-10482']);
    expect(
      filterStoreRecords(
        'returns',
        source.rows(store, 'returns'),
        Object.assign(new StoreQueryDto(), {
          customers: 'Sarah Johnson',
          statuses: 'Requested',
          reasons: 'Defective',
        }),
      ).map((r) => r.id),
    ).toEqual(['RTN-0341']);
    expect(
      filterStoreRecords(
        'inventory',
        source.rows(store, 'inventory'),
        Object.assign(new StoreQueryDto(), {
          levels: 'Low Stock',
          categories: 'Course|Subscription',
          maxStock: 20,
        }),
      )
        .slice(0, 2)
        .map((r) => r.id),
    ).toEqual(['PYM-031', 'RSP-067']);
    const sorted = filterStoreRecords(
      'orders',
      source.rows(store, 'orders'),
      Object.assign(new StoreQueryDto(), { sort: 'amountCents', direction: 'desc' }),
    );
    expect(sorted[0]!.amountCents).toBeGreaterThanOrEqual(sorted[1]!.amountCents!);
  });
  test('rejects impossible dates, unknown/oversized selections, wrong-section fields, reversed bounds and unsupported sorts', () => {
    const source = new SampleCommerceSource();
    for (const fields of [
      { from: '2027-02-30' },
      { from: '2027-07-30', to: '2027-07-01' },
      { minAmountCents: 10, maxAmountCents: 9 },
      { minStock: 0 },
      { locations: 'Portland, OR' },
      { statuses: 'UNKNOWN' },
      { sort: 'orders' },
      { statuses: Array(51).fill('Active').join('|') },
    ])
      expect(() =>
        filterStoreRecords(
          'catalogue',
          source.rows(store, 'catalogue'),
          Object.assign(new StoreQueryDto(), fields),
        ),
      ).toThrow();
    expect(() =>
      filterStoreRecords(
        'returns',
        source.rows(store, 'returns'),
        Object.assign(new StoreQueryDto(), { minAmountCents: 0 }),
      ),
    ).toThrow('Amount filters');
  });
  test('keeps known details scoped, missing data unavailable and unsupported variants free of borrowed quantities', async () => {
    const { products } = setup();
    const detail = await products.detail(
      identity,
      'request',
      store,
      'inventory',
      'WBH-001',
      Object.assign(new StoreDetailQueryDto(), { variant: 'White' }),
    );
    expect(detail.inventory).toMatchObject({
      quantitiesAvailable: false,
      current: null,
      reserved: null,
      available: null,
      valuationCents: null,
      reorderPoint: null,
      restocked: null,
    });
    expect(detail.record.stock).toBeUndefined();
    const other = await products.detail(
      identity,
      'request',
      store,
      'customers',
      'CUS-10483',
      new StoreDetailQueryDto(),
    );
    expect(other.detailedReferenceAvailable).toBe(false);
    expect(other.customer).toBeUndefined();
    expect(
      (
        await products.detail(
          identity,
          'request',
          store,
          'returns',
          'RTN-0341',
          new StoreDetailQueryDto(),
        )
      ).returnRequest,
    ).toMatchObject({ refundCents: 8999, merchantDecision: 'Approved', customerId: 'CUS-10482' });
    await expect(
      products.detail(
        identity,
        'request',
        store,
        'catalogue',
        'unknown',
        new StoreDetailQueryDto(),
      ),
    ).rejects.toMatchObject({ code: 'SAMPLE_RECORD_NOT_FOUND' });
  });
  test('paginates actual histories and purchases; missing profiles have no borrowed messages', async () => {
    const { products } = setup();
    const history = await products.history(
      identity,
      'request',
      store,
      'catalogue',
      'WBH-001',
      Object.assign(new StoreHistoryQueryDto(), { pageSize: 5 }),
    );
    expect(history.pagination.total).toBe(5);
    expect(history.items.at(-1)!.previousCents).toBeNull();
    const purchases = await products.purchases(
      identity,
      'request',
      store,
      'CUS-10482',
      new CustomerPurchasesQueryDto(),
    );
    expect(purchases.referenceOrderCount).toBe(12);
    expect(purchases.pagination.total).toBe(5);
    const messages = await products.conversation(
      identity,
      'request',
      store,
      'CUS-10483',
      new StoreConversationQueryDto(),
    );
    expect(messages).toMatchObject({ available: false, deliveryAvailable: false, items: [] });
    const notes = await products.notes(
      identity,
      'request',
      store,
      'CUS-10482',
      new CommercePageDto(),
    );
    expect(notes.pagination.total).toBe(2);
    expect(
      (
        await products.list(
          identity,
          'request',
          store,
          'customers',
          Object.assign(new StoreQueryDto(), { page: 146 }),
        )
      ).items,
    ).toHaveLength(6);
  });
  test('validates actions without mutating source records, saving text, sending messages or claiming refunds', async () => {
    const { products, source, actions } = setup();
    const before = source.rows(store, 'inventory')[0];
    const adjusted = await products.adjust(identity, 'request', store, 'WBH-001', {
      current: 340,
      reserved: 241,
      reason: 'Test-only reason',
    });
    expect(adjusted).toMatchObject({
      applied: false,
      current: 340,
      reserved: 241,
      available: 99,
      change: 95,
    });
    expect(JSON.stringify(adjusted)).not.toContain('Test-only reason');
    expect(source.rows(store, 'inventory')[0]).toEqual(before);
    await expect(
      products.adjust(identity, 'request', store, 'WBH-001', {
        current: 2,
        reserved: 3,
        reason: 'x',
      }),
    ).rejects.toMatchObject({ code: 'INVALID_STOCK_RANGE' });
    await expect(
      products.adjust(identity, 'request', store, 'WBH-001', {
        current: 2,
        reserved: 1,
        reason: 'x',
        variant: 'Blue',
      }),
    ).rejects.toMatchObject({ code: 'VARIANT_REFERENCE_UNAVAILABLE' });
    expect(
      await products.reviewReturn(identity, 'request', store, 'RTN-0341', { decision: 'Approved' }),
    ).toMatchObject({ applied: false, deliveryAttempted: false, proposedStatus: 'Approved' });
    expect(source.rows(store, 'returns')[1]!.status).toBe('Requested');
    await expect(
      products.reviewReturn(identity, 'request', store, 'RTN-0339', { decision: 'Approved' }),
    ).rejects.toMatchObject({ code: 'RETURN_NOT_PENDING' });
    const message = await products.conversationPreview(
      identity,
      'request',
      store,
      'CUS-10482',
      { text: 'Do not store this message' },
      'message',
    );
    expect(message).toMatchObject({ applied: false, deliveryAttempted: false });
    expect(JSON.stringify(message)).not.toContain('Do not store');
    expect(
      (
        await products.conversation(
          identity,
          'request',
          store,
          'CUS-10482',
          new StoreConversationQueryDto(),
        )
      ).items,
    ).toHaveLength(4);
    expect(actions.every((action) => !action.includes('Do not'))).toBe(true);
  });
  test('validates segment counts, duplicate names and unavailable purchase categories', async () => {
    const { products, source } = setup();
    const rows = source.rows(store, 'customers').slice(0, 10);
    expect(segmentCount('Spent over', '1000', rows)).toBe(3);
    expect(segmentCount('Inactive for', '10', rows)).toBe(3);
    expect(segmentCount('Purchased category', 'Shoes', rows)).toBeNull();
    expect(() => segmentCount('Spent over', '0.001', rows)).toThrow();
    expect(() => segmentCount('Inactive for', '1.5', rows)).toThrow();
    const result = await products.previewSegments(identity, 'request', store, {
      segments: [
        { name: 'VIP', rule: 'Spent over', value: '1000' },
        { name: 'Shoes', rule: 'Purchased category', value: 'Shoes' },
      ],
    });
    expect(result.segments[1]).toMatchObject({ count: null, countAvailable: false });
    expect((await products.segments(identity, 'request', store)).items).toEqual([]);
    await expect(
      products.previewSegments(identity, 'request', store, {
        segments: [
          { name: 'VIP', rule: 'Spent over', value: '1000' },
          { name: 'vip', rule: 'Spent over', value: '1000' },
        ],
      }),
    ).rejects.toMatchObject({ code: 'DUPLICATE_SEGMENT' });
  });
  test('exports attributed CSV and client-print models instead of false PDF downloads', async () => {
    const { products } = setup();
    const csv = await products.exportOrder(
      identity,
      'request',
      store,
      'ORD-2838',
      new StoreExportQueryDto(),
    );
    expect(csv).toMatchObject({ binaryAvailable: false, format: 'csv' });
    expect(csv.content).toContain('Figma sample');
    expect(csv.content).toContain('FedEx Express');
    expect(csv.content).toContain('NFC-073');
    const pdf = await products.exportOrder(
      identity,
      'request',
      store,
      'ORD-2838',
      Object.assign(new StoreExportQueryDto(), { format: 'pdf' }),
    );
    expect(pdf).toMatchObject({ binaryAvailable: false, format: 'pdf' });
    expect(pdf.printModel?.record.id).toBe('ORD-2838');
    expect(sampleCsv([['=CMD', '+CMD', '-CMD', '@CMD']])).toContain("'=CMD");
  });
  test('serves four independent subscription references and never invents billing or feature definitions', async () => {
    const { subscriptions } = setup();
    const overview = await subscriptions.overview(identity, 'request');
    expect(overview).toMatchObject({
      billingAvailable: false,
      planEditingAvailable: false,
      featureConfigurationAvailable: false,
    });
    const list = await subscriptions.list(
      identity,
      'request',
      Object.assign(new SubscriptionQueryDto(), { status: 'Inactive' }),
    );
    expect(list.items.map((p) => p.id)).toEqual(['starter-legacy']);
    expect(await subscriptions.detail(identity, 'request', 'premium')).toMatchObject({
      totalReferenceFeatures: 17,
      featureDefinitionsAvailable: false,
      plan: { cents: 29900, merchants: 94 },
    });
    await expect(subscriptions.detail(identity, 'request', 'unknown')).rejects.toMatchObject({
      code: 'SAMPLE_PLAN_NOT_FOUND',
    });
  });
  test('fails closed for default/production modes and fresh database authorization failures', async () => {
    for (const [mode, node, database] of [
      ['unavailable', 'test', 'local'],
      ['figma-sample', 'production', 'local'],
      ['figma-sample', 'development', 'production'],
    ]) {
      const { products, actions } = setup(mode, node, database);
      await expect(products.catalog(identity, 'request')).rejects.toMatchObject({
        code: 'COMMERCE_SOURCE_UNAVAILABLE',
      });
      expect(actions).toHaveLength(0);
    }
    const setupDenied = setup();
    setupDenied.deny();
    await expect(setupDenied.products.catalog(identity, 'request')).rejects.toThrow(
      'Fresh database authorization rejected',
    );
    expect(setupDenied.actions).toHaveLength(0);
    const valid = {
      DATABASE_URL: 'postgresql://xelen_app:fixture@localhost/xelen_test',
      JWT_ACCESS_SECRET: randomBytes(64).toString('hex'),
      JWT_REFRESH_SECRET: randomBytes(64).toString('hex'),
      TOKEN_HASH_SECRET: randomBytes(64).toString('hex'),
      MFA_ENCRYPTION_KEY: randomBytes(32).toString('base64'),
    };
    expect(parseEnvironment(valid).COMMERCE_DATA_SOURCE).toBe('unavailable');
    expect(() =>
      parseEnvironment({ ...valid, NODE_ENV: 'production', COMMERCE_DATA_SOURCE: 'figma-sample' }),
    ).toThrow('nonproduction');
  });
  test('rejects DTO mass assignment, invalid quantities, empty/oversized content and nested segment overflow', async () => {
    const options = { whitelist: true, forbidNonWhitelisted: true, forbidUnknownValues: true };
    for (const payload of [
      { current: 1, reserved: 0, reason: 'ok', role: 'SUPER_ADMIN' },
      { current: 1.5, reserved: 0, reason: 'ok' },
      { current: 10000001, reserved: 0, reason: 'ok' },
    ])
      expect(
        (await validate(plainToInstance(StockPreviewDto, payload), options)).length,
      ).toBeGreaterThan(0);
    expect(
      (await validate(plainToInstance(TextPreviewDto, { text: '  ' }), options)).length,
    ).toBeGreaterThan(0);
    expect(
      (
        await validate(
          plainToInstance(SegmentsPreviewDto, {
            segments: Array(21).fill({ name: 'x', rule: 'Spent over', value: '10' }),
          }),
          options,
        )
      ).length,
    ).toBeGreaterThan(0);
    expect(
      (await validate(plainToInstance(StoreQueryDto, { minAmountCents: 1.5 }), options)).length,
    ).toBeGreaterThan(0);
  });
});
