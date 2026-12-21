import type { StoreArtifactDto } from './dto/commerce-response.dto.js';
import { Injectable } from '@nestjs/common';
import { ApiError } from '../../../common/exceptions/api-error.js';
import { paginate } from '../../../common/utils/sample-query.js';
import type { AuthenticatedUser } from '../../../types/auth.js';
import { CommerceSampleAccess } from './commerce-access.service.js';
import { commerceSampleMetadata, storeSections, type StoreSection } from './commerce.types.js';
import { storeTableConfig } from './data/store-tables.js';
import { filterStoreRecords, segmentCount } from './commerce-query.js';
import { storeOrderCsv } from './commerce-order-export.js';
import type {
  CustomerPurchasesQueryDto,
  CommercePageDto,
  StoreQueryDto,
  StoreDetailQueryDto,
  StoreHistoryQueryDto,
  StoreConversationQueryDto,
  StoreExportQueryDto,
} from './dto/commerce-query.dto.js';
import type {
  StockPreviewDto,
  ReturnPreviewDto,
  TextPreviewDto,
  SegmentsPreviewDto,
} from './dto/commerce-actions.dto.js';
const ranges = (section: StoreSection) =>
  section === 'catalogue' || section === 'orders'
    ? ['minAmountCents', 'maxAmountCents', ...(section === 'catalogue' ? ['from', 'to'] : [])]
    : section === 'inventory'
      ? ['minStock', 'maxStock']
      : section === 'customers'
        ? ['minOrders', 'maxOrders', 'minAmountCents', 'maxAmountCents', 'from', 'to']
        : ['from', 'to'];
@Injectable()
export class ProductsStoreService {
  constructor(private readonly samples: CommerceSampleAccess) {}
  catalog(user: AuthenticatedUser, requestId: string) {
    return this.samples.run(user, requestId, 'CATALOG', (source) => ({
      ...commerceSampleMetadata,
      version: 'figma-products-store-2026-12-21',
      stores: source.stores(),
      sections: storeSections.map((section) => ({
        section,
        title: storeTableConfig[section].title,
        sortableFields: [
          'id',
          ...storeTableConfig[section].columns.filter((c) => c.sort).map((c) => c.key),
        ],
        filterFields: [
          ...source.filters('giant-supply', section).map((f) => f.key),
          ...ranges(section),
        ],
      })),
      segmentRules: ['Spent over', 'Purchased category', 'Inactive for'],
      providerDeliveryAvailable: false,
    }));
  }
  overview(user: AuthenticatedUser, requestId: string, store: string) {
    return this.samples.run(user, requestId, 'OVERVIEW', (source) => source.overview(store));
  }
  filterOptions(user: AuthenticatedUser, requestId: string, store: string, section: StoreSection) {
    return this.samples.run(user, requestId, 'FILTER_OPTIONS', (source) => ({
      ...commerceSampleMetadata,
      filters: source.filters(store, section),
      ranges: ranges(section),
      predicatesAppliedToKpis: false,
    }));
  }
  list(
    user: AuthenticatedUser,
    requestId: string,
    store: string,
    section: StoreSection,
    query: StoreQueryDto,
  ) {
    return this.samples.run(user, requestId, 'RECORD_LIST', (source) => ({
      ...commerceSampleMetadata,
      store: source.store(store),
      ...paginate(filterStoreRecords(section, source.rows(store, section), query), query),
    }));
  }
  detail(
    user: AuthenticatedUser,
    requestId: string,
    store: string,
    section: StoreSection,
    id: string,
    query: StoreDetailQueryDto,
  ) {
    return this.samples.run(user, requestId, 'RECORD_DETAIL', (source) =>
      source.detail(store, section, id, query.variant),
    );
  }
  history(
    user: AuthenticatedUser,
    requestId: string,
    store: string,
    section: StoreSection,
    id: string,
    query: StoreHistoryQueryDto,
  ) {
    return this.samples.run(user, requestId, 'RECORD_HISTORY', (source) => {
      if (!['catalogue', 'inventory'].includes(section))
        throw new ApiError(
          400,
          'HISTORY_NOT_SUPPORTED',
          'History is supplied only for catalogue and inventory.',
        );
      const detail = source.detail(store, section, id);
      const rows = source
        .history(store, section, id)
        .sort(
          (a, b) =>
            a.date.localeCompare(b.date) * (query.direction === 'asc' ? 1 : -1) ||
            a.id.localeCompare(b.id),
        );
      return {
        ...commerceSampleMetadata,
        available: detail.detailedReferenceAvailable,
        ...paginate(rows, query),
      };
    });
  }
  purchases(
    user: AuthenticatedUser,
    requestId: string,
    store: string,
    id: string,
    query: CustomerPurchasesQueryDto,
  ) {
    return this.samples.run(user, requestId, 'CUSTOMER_PURCHASES', (source) => {
      const detail = source.detail(store, 'customers', id);
      const rows = source.purchases(store, id);
      if (query.sort)
        rows.sort(
          (a, b) =>
            (a.cents - b.cents) * (query.direction === 'asc' ? 1 : -1) || a.id.localeCompare(b.id),
        );
      return {
        ...commerceSampleMetadata,
        available: !!detail.customer,
        referenceOrderCount: detail.customer?.referenceOrderCount ?? null,
        ...paginate(rows, query),
      };
    });
  }
  notes(
    user: AuthenticatedUser,
    requestId: string,
    store: string,
    id: string,
    query: CommercePageDto,
  ) {
    return this.samples.run(user, requestId, 'CUSTOMER_NOTES', (source) => {
      const detail = source.detail(store, 'customers', id);
      return {
        ...commerceSampleMetadata,
        available: !!detail.customer,
        ...paginate(source.notes(store, id), query),
      };
    });
  }
  conversation(
    user: AuthenticatedUser,
    requestId: string,
    store: string,
    id: string,
    query: StoreConversationQueryDto,
  ) {
    return this.samples.run(user, requestId, 'CUSTOMER_CONVERSATION', (source) => {
      const detail = source.detail(store, 'customers', id);
      return {
        ...commerceSampleMetadata,
        available: !!detail.customer,
        kind: query.kind,
        deliveryAvailable: false,
        items: source.conversation(store, id, query.kind),
      };
    });
  }
  segments(user: AuthenticatedUser, requestId: string, store: string) {
    return this.samples.run(user, requestId, 'SEGMENTS_READ', (source) => {
      source.store(store);
      return {
        ...commerceSampleMetadata,
        items: [],
        explanation:
          'Segment definitions exist only in the frontend visit. No server-side sample segment is saved.',
      };
    });
  }
  private assertText(body: TextPreviewDto) {
    if (!body.text.trim() || body.text.length > 2000)
      throw new ApiError(400, 'INVALID_TEXT', 'Use between one and 2,000 nonblank characters.');
  }
  private preview(action: string, id: string) {
    return {
      ...commerceSampleMetadata,
      status: 'VALIDATED_PREVIEW',
      applied: false,
      deliveryAttempted: false,
      action,
      recordId: id,
    };
  }
  adjust(
    user: AuthenticatedUser,
    requestId: string,
    store: string,
    id: string,
    body: StockPreviewDto,
  ) {
    return this.samples.run(user, requestId, 'STOCK_PREVIEW', (source) => {
      const detail = source.detail(store, 'inventory', id, body.variant);
      if (detail.inventory?.quantitiesAvailable === false)
        throw new ApiError(
          409,
          'VARIANT_REFERENCE_UNAVAILABLE',
          'Stock quantities are unavailable for the selected variant.',
        );
      if (body.reserved > body.current)
        throw new ApiError(
          400,
          'INVALID_STOCK_RANGE',
          'Reserved stock cannot exceed current stock.',
        );
      if (detail.record.stock === undefined)
        throw new ApiError(
          409,
          'STOCK_REFERENCE_UNAVAILABLE',
          'Stock quantities are not supplied for this record.',
        );
      return {
        ...this.preview('stock-adjustment', id),
        current: body.current,
        reserved: body.reserved,
        available: body.current - body.reserved,
        change: body.current - detail.record.stock,
      };
    });
  }
  reviewReturn(
    user: AuthenticatedUser,
    requestId: string,
    store: string,
    id: string,
    body: ReturnPreviewDto,
  ) {
    return this.samples.run(user, requestId, 'RETURN_REVIEW_PREVIEW', (source) => {
      const detail = source.detail(store, 'returns', id);
      if (detail.record.status !== 'Requested')
        throw new ApiError(
          409,
          'RETURN_NOT_PENDING',
          'Only requested sample returns support a review preview.',
        );
      return { ...this.preview('return-review', id), proposedStatus: body.decision };
    });
  }
  remove(
    user: AuthenticatedUser,
    requestId: string,
    store: string,
    section: StoreSection,
    id: string,
    intent: 'remove',
  ) {
    return this.samples.run(user, requestId, 'REMOVE_PREVIEW', (source) => {
      if (intent !== 'remove')
        throw new ApiError(
          400,
          'ACTION_NOT_SUPPORTED',
          'Use the supported removal preview intent.',
        );
      source.detail(store, section, id);
      if (section === 'inventory')
        throw new ApiError(
          400,
          'ACTION_NOT_SUPPORTED',
          'Inventory removal is not part of the approved screen.',
        );
      return this.preview('remove', id);
    });
  }
  notePreview(
    user: AuthenticatedUser,
    requestId: string,
    store: string,
    id: string,
    body: TextPreviewDto,
  ) {
    return this.samples.run(user, requestId, 'CUSTOMER_NOTE_PREVIEW', (source) => {
      this.assertText(body);
      source.detail(store, 'customers', id);
      return this.preview('customer-note', id);
    });
  }
  conversationPreview(
    user: AuthenticatedUser,
    requestId: string,
    store: string,
    id: string,
    body: TextPreviewDto,
    kind: 'message' | 'internal-note',
  ) {
    return this.samples.run(user, requestId, 'CONVERSATION_PREVIEW', (source) => {
      this.assertText(body);
      const detail = source.detail(store, 'customers', id);
      if (!detail.customer)
        throw new ApiError(
          409,
          'CONVERSATION_UNAVAILABLE',
          'No conversation reference is supplied for this customer.',
        );
      return this.preview(kind, id);
    });
  }
  previewSegments(
    user: AuthenticatedUser,
    requestId: string,
    store: string,
    body: SegmentsPreviewDto,
  ) {
    return this.samples.run(user, requestId, 'SEGMENTS_PREVIEW', (source) => {
      const names = body.segments.map((s) => s.name.toLowerCase());
      const ids = body.segments.flatMap((s) => (s.id ? [s.id] : []));
      if (new Set(names).size !== names.length || new Set(ids).size !== ids.length)
        throw new ApiError(400, 'DUPLICATE_SEGMENT', 'Use unique segment names and identifiers.');
      const rows = source.rows(store, 'customers');
      return {
        ...this.preview('segment-definitions', store),
        segments: body.segments.map((segment) => {
          const count = segmentCount(segment.rule, segment.value, rows);
          return { ...segment, count, countAvailable: count !== null };
        }),
      };
    });
  }
  exportOrder(
    user: AuthenticatedUser,
    requestId: string,
    store: string,
    id: string,
    query: StoreExportQueryDto,
  ): Promise<StoreArtifactDto> {
    return this.samples.run(user, requestId, 'ORDER_EXPORT', (source) => {
      const detail = source.detail(store, 'orders', id);
      return query.format === 'csv'
        ? {
            ...commerceSampleMetadata,
            format: 'csv',
            binaryAvailable: false,
            fileName: 'zellen-sample-' + detail.record.id + '.csv',
            contentType: 'text/csv;charset=utf-8',
            content: storeOrderCsv(detail.record, detail.store.name),
          }
        : { ...commerceSampleMetadata, format: 'pdf', binaryAvailable: false, printModel: detail };
    });
  }
}
