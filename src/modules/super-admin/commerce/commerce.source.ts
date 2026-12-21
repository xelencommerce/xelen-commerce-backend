import { Injectable } from '@nestjs/common';
import { ApiError } from '../../../common/exceptions/api-error.js';
import {
  storeMerchants,
  storeSampleRows,
  productDetailKpis,
  inventoryKpis,
  orderKpis,
  returnKpis,
} from './data/products-store.js';
import {
  storeCustomerKpis,
  storeCustomerPurchases,
  storeCustomerNotes,
  storeCustomerMessages,
  storeCustomerInternalNotes,
} from './data/store-customers.js';
import {
  productDescription,
  productPriceHistory,
  inventoryHistory,
  orderLineItems,
  orderTimeline,
} from './data/store-details.js';
import { returnConditionPhotos, returnTimeline } from './data/store-returns.js';
import { subscriptionPlans, subscriptionKpis } from './data/subscriptions.js';
import { storeFilterDefinitions, type StoreFilterDefinition } from './data/store-filters.js';
import {
  commerceSampleMetadata,
  storeSections,
  type StoreMerchant,
  type StoreSection,
  type StoreRow,
  type SubscriptionPlan,
  type CommerceKpi,
} from './commerce.types.js';
import type {
  StoreOverviewDto,
  StoreDetailDto,
  StoreHistoryItemDto,
  CustomerPurchaseDto,
  CustomerNoteDto,
  CustomerMessageDto,
  ReferenceAssetDto,
} from './dto/commerce-response.dto.js';
export interface CommerceDataSource {
  stores(): StoreMerchant[];
  rows(storeId: string, section: StoreSection): StoreRow[];
  store(storeId: string): StoreMerchant;
  overview(storeId: string): StoreOverviewDto;
  filters(storeId: string, section: StoreSection): StoreFilterDefinition[];
  detail(storeId: string, section: StoreSection, id: string, variant?: string): StoreDetailDto;
  history(
    storeId: string,
    section: StoreSection,
    id: string,
    variant?: string,
  ): StoreHistoryItemDto[];
  purchases(storeId: string, id: string): CustomerPurchaseDto[];
  notes(storeId: string, id: string): CustomerNoteDto[];
  conversation(storeId: string, id: string, kind: 'messages' | 'notes'): CustomerMessageDto[];
  plans(): SubscriptionPlan[];
  subscriptionKpis(): CommerceKpi[];
}
const asset = (key: string, label: string): ReferenceAssetDto => ({
  assetKey: 'products-store/' + key,
  label,
  downloadAvailable: false,
});
@Injectable()
export class SampleCommerceSource implements CommerceDataSource {
  stores() {
    return structuredClone(storeMerchants);
  }
  store(storeId: string) {
    const store = storeMerchants.find((s) => s.id === storeId);
    if (!store)
      throw new ApiError(
        404,
        'SAMPLE_STORE_NOT_FOUND',
        'The requested sample store was not found.',
      );
    return structuredClone(store);
  }
  rows(storeId: string, section: StoreSection) {
    return storeSampleRows(section, this.store(storeId));
  }
  private row(storeId: string, section: StoreSection, id: string) {
    const row = this.rows(storeId, section).find((r) => r.id === id);
    if (!row)
      throw new ApiError(
        404,
        'SAMPLE_RECORD_NOT_FOUND',
        'The requested sample record was not found in this store.',
      );
    return row;
  }
  filters(storeId: string, section: StoreSection) {
    return structuredClone(storeFilterDefinitions(section, this.rows(storeId, section)));
  }
  overview(storeId: string): StoreOverviewDto {
    const store = this.store(storeId);
    return {
      ...commerceSampleMetadata,
      store,
      sections: storeSections.map((section) => ({
        section,
        total: this.rows(storeId, section).length,
        kpis: structuredClone(
          section === 'catalogue'
            ? []
            : section === 'inventory'
              ? inventoryKpis
              : section === 'orders'
                ? orderKpis
                : section === 'returns'
                  ? returnKpis
                  : storeCustomerKpis,
        ),
      })),
    };
  }
  detail(storeId: string, section: StoreSection, id: string, variant?: string): StoreDetailDto {
    const record = this.row(storeId, section, id);
    const store = this.store(storeId);
    if (variant && (section !== 'inventory' || !record.isReference || id !== 'WBH-001'))
      throw new ApiError(
        400,
        'UNSUPPORTED_VARIANT',
        'Variant selection is not supplied for this record.',
      );
    const known =
      record.isReference &&
      ((['catalogue', 'inventory'].includes(section) && id === 'WBH-001') ||
        (section === 'orders' && id === 'ORD-2838') ||
        (section === 'returns' && id === 'RTN-0341') ||
        (section === 'customers' && id === 'CUS-10482'));
    const result: StoreDetailDto = {
      ...commerceSampleMetadata,
      store,
      record,
      detailedReferenceAvailable: known,
    };
    if (!known) return result;
    if (section === 'catalogue' || section === 'inventory') {
      result.product = {
        description: productDescription,
        category: 'Product / Electronics',
        created: '2027-07-15',
        updated: '2027-09-02',
        gallery: [
          'headphones-main',
          'headphones-2',
          'headphones-3',
          'headphones-4',
          'headphones-5',
          'headphones-6',
        ].map((key, i) =>
          asset(
            key,
            [
              'Front angle',
              'Side angle',
              'Folded headphones',
              'Ear cushion detail',
              'Case and accessories',
              'Headphones on desk',
            ][i]!,
          ),
        ),
        kpis: section === 'catalogue' ? structuredClone(productDetailKpis) : [],
      };
    }
    if (section === 'inventory') {
      const selected = variant ?? 'Black',
        available = selected === 'Black';
      result.inventory = {
        selectedVariant: selected,
        variants: ['Black', 'White', 'Gray', 'Blue', 'Orange'],
        quantitiesAvailable: available,
        current: available ? (record.stock ?? null) : null,
        reserved: available ? (record.reserved ?? null) : null,
        available: available ? (record.available ?? null) : null,
        valuationUnitCents: available ? 8900 : null,
        valuationCents: available ? (record.stock ?? 0) * 8900 : null,
        sku: available ? 'WBH-001-BLK' : null,
        reorderPoint: available ? 50 : null,
        restocked: available ? '2027-08-28' : null,
      };
      if (!available) {
        delete record.stock;
        delete record.reserved;
        delete record.available;
        delete record.warehouse;
        record.status = 'Unavailable';
        record.variant = selected;
      }
    }
    const lineItems = orderLineItems.map(({ price, ...row }) => ({
      ...row,
      unitPriceCents: price,
      totalCents: price * row.quantity,
    }));
    if (section === 'orders')
      result.order = {
        orderedAtDisplay: 'Jul 25, 2027 · 10:23 AM',
        paymentDate: '2027-07-25',
        refundCents: null,
        lineItems,
        timeline: orderTimeline.map(([label, date]) => ({ label: label!, displayDate: date! })),
        carrier: 'FedEx Express',
        trackingNumber: '1Z999AA10123456784',
        estimatedDelivery: '2027-07-28',
        actualDelivery: '2027-07-27',
        shippingAddress: '123 Oak St, Portland, OR',
        customerId: 'CUS-10482',
        customerEmail: 'sarah.johnson@email.com',
        paymentMethod: 'Visa •••• 4242',
        transactionId: 'TXN-8847291',
        processor: 'Stripe',
        returnsStatus: 'No returns filed',
      };
    if (section === 'returns')
      result.returnRequest = {
        requestedAtDisplay: 'Jul 29, 2027 · 10:23 AM',
        refundCents: 8999,
        items: 1,
        condition: 'Damaged — left ear cup not producing sound',
        photos: returnConditionPhotos.map((key, i) => ({
          assetKey: key,
          label: 'Headphone condition photo ' + (i + 1),
          downloadAvailable: false,
        })),
        inspectorNotes:
          'Confirmed defect in the left audio driver. Product is within the warranty period, with no signs of physical damage or misuse.',
        responseDate: 'Jul 30, 2027 · 09:10 AM',
        refundMethod: 'Original payment method',
        replacement: 'Yes — ships Jul 31, 2027',
        merchantDecision: 'Approved',
        merchantNotes:
          'Return approved. Product confirmed defective upon inspection photos. Full refund authorised to the original payment method, and a replacement unit will ship within 2 business days.',
        customerId: 'CUS-10482',
        customerEmail: 'sarah.johnson@email.com',
        lineItems: lineItems.slice(0, 1),
        timeline: returnTimeline.map((item) => ({
          label: item.title,
          displayDate: item.date,
          state: item.state,
        })),
      };
    if (section === 'customers')
      result.customer = {
        phoneDisplay: '+1 (917) 339-6416',
        conversationStatus: 'Open',
        previousConversations: [
          { title: 'Shipping inquiry', displayDate: 'Jul 2', status: 'Resolved' },
          { title: 'Product question', displayDate: 'Jun 5', status: 'Resolved' },
        ],
        displayId: id,
        tags: ['High Value', 'Repeat Buyer', 'Portland Metro', 'Early Adopter'],
        portrait: asset('store-sarah-portrait', 'Sarah Johnson'),
        lifetimeValueCents: 184723,
        previousQuarterCents: 151240,
        averageOrderValueCents: 15394,
        purchaseFrequencyDisplay: '0.7x / month',
        growthDisplay: '+22.1%',
        referenceOrderCount: 12,
        chartSeriesAvailable: false,
        externalMessagingAvailable: false,
      };
    return structuredClone(result);
  }
  history(
    storeId: string,
    section: StoreSection,
    id: string,
    variant?: string,
  ): StoreHistoryItemDto[] {
    const detail = this.detail(storeId, section, id, variant);
    if (!detail.detailedReferenceAvailable || detail.inventory?.quantitiesAvailable === false)
      return [];
    if (section === 'catalogue')
      return productPriceHistory.map(({ previous, next, ...row }) => ({
        ...row,
        previousCents: previous,
        nextCents: next,
      }));
    if (section === 'inventory')
      return structuredClone(inventoryHistory).map((row, i) => ({
        ...row,
        id: 'stock-' + (i + 1),
      }));
    throw new ApiError(
      400,
      'HISTORY_NOT_SUPPORTED',
      'History is supplied only for catalogue and inventory records.',
    );
  }
  purchases(storeId: string, id: string) {
    const row = this.row(storeId, 'customers', id);
    return structuredClone(row.isReference && id === 'CUS-10482' ? storeCustomerPurchases : []);
  }
  notes(storeId: string, id: string) {
    const row = this.row(storeId, 'customers', id);
    return structuredClone(row.isReference && id === 'CUS-10482' ? storeCustomerNotes : []);
  }
  conversation(storeId: string, id: string, kind: 'messages' | 'notes') {
    const row = this.row(storeId, 'customers', id);
    return structuredClone(
      row.isReference && id === 'CUS-10482'
        ? kind === 'notes'
          ? storeCustomerInternalNotes
          : storeCustomerMessages
        : [],
    );
  }
  plans() {
    return structuredClone(subscriptionPlans);
  }
  subscriptionKpis() {
    return structuredClone(subscriptionKpis);
  }
}
