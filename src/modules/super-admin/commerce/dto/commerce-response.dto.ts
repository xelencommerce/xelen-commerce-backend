import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { storeSections } from '../commerce.types.js';
export class CommerceSampleDto {
  @ApiProperty({ enum: ['FIGMA_SAMPLE'] }) dataSource!: string;
  @ApiProperty({ enum: [true] }) isSample!: boolean;
  @ApiProperty({ enum: [false] }) persistent!: boolean;
  @ApiProperty({ enum: ['USD'] }) currency!: string;
  @ApiProperty({ example: 'integer USD cents' }) moneyEncoding!: string;
}
export class CommercePaginationDto {
  @ApiProperty() page!: number;
  @ApiProperty() pageSize!: number;
  @ApiProperty() total!: number;
  @ApiProperty() totalPages!: number;
}
export class CommerceKpiDto {
  @ApiProperty() title!: string;
  @ApiProperty() value!: string;
  @ApiProperty() description!: string;
  @ApiPropertyOptional() tag?: string;
  @ApiPropertyOptional({ enum: ['up', 'down'] }) direction?: string;
  @ApiPropertyOptional({ enum: ['positive', 'negative'] }) tone?: string;
}
export class StoreMerchantDto {
  @ApiProperty() id!: string;
  @ApiProperty() name!: string;
  @ApiProperty() products!: number;
  @ApiPropertyOptional({
    description: 'Client-bundled reference artwork key, never a download URL.',
  })
  logo?: string;
}
export class StoreRecordDto {
  @ApiProperty() id!: string;
  @ApiProperty({ enum: [...storeSections] }) kind!: string;
  @ApiProperty() title!: string;
  @ApiProperty() status!: string;
  @ApiProperty({ format: 'date' }) date!: string;
  @ApiProperty() isReference!: boolean;
  @ApiPropertyOptional() sku?: string;
  @ApiPropertyOptional() category?: string;
  @ApiPropertyOptional() shareLink?: string;
  @ApiPropertyOptional() variant?: string;
  @ApiPropertyOptional() warehouse?: string;
  @ApiPropertyOptional() customer?: string;
  @ApiPropertyOptional() email?: string;
  @ApiPropertyOptional() phone?: string;
  @ApiPropertyOptional() location?: string;
  @ApiPropertyOptional() payment?: string;
  @ApiPropertyOptional() fulfillment?: string;
  @ApiPropertyOptional() shipping?: string;
  @ApiPropertyOptional() orderId?: string;
  @ApiPropertyOptional() reason?: string;
  @ApiPropertyOptional() segment?: string;
  @ApiPropertyOptional() lastPurchase?: string;
  @ApiPropertyOptional() amountCents?: number;
  @ApiPropertyOptional() stock?: number;
  @ApiPropertyOptional() reserved?: number;
  @ApiPropertyOptional() available?: number;
  @ApiPropertyOptional() items?: number;
  @ApiPropertyOptional() orders?: number;
}
export class StoreSectionCatalogDto {
  @ApiProperty({ enum: [...storeSections] }) section!: string;
  @ApiProperty() title!: string;
  @ApiProperty({ type: [String] }) sortableFields!: string[];
  @ApiProperty({ type: [String] }) filterFields!: string[];
}
export class CommerceCatalogDto extends CommerceSampleDto {
  @ApiProperty() version!: string;
  @ApiProperty({ type: [StoreMerchantDto] }) stores!: StoreMerchantDto[];
  @ApiProperty({ type: [StoreSectionCatalogDto] }) sections!: StoreSectionCatalogDto[];
  @ApiProperty({ type: [String] }) segmentRules!: string[];
  @ApiProperty({ enum: [false] }) providerDeliveryAvailable!: boolean;
}
export class StoreSectionOverviewDto {
  @ApiProperty({ enum: [...storeSections] }) section!: string;
  @ApiProperty() total!: number;
  @ApiProperty({ type: [CommerceKpiDto] }) kpis!: CommerceKpiDto[];
}
export class StoreOverviewDto extends CommerceSampleDto {
  @ApiProperty({ type: StoreMerchantDto }) store!: StoreMerchantDto;
  @ApiProperty({ type: [StoreSectionOverviewDto] }) sections!: StoreSectionOverviewDto[];
}
export class StorePageDto extends CommerceSampleDto {
  @ApiProperty({ type: StoreMerchantDto }) store!: StoreMerchantDto;
  @ApiProperty({ type: [StoreRecordDto] }) items!: StoreRecordDto[];
  @ApiProperty({ type: CommercePaginationDto }) pagination!: CommercePaginationDto;
}
export class ReferenceAssetDto {
  @ApiProperty({
    description:
      'Existing frontend reference asset key. No storage permission or public URL is implied.',
  })
  assetKey!: string;
  @ApiProperty() label!: string;
  @ApiProperty({ enum: [false] }) downloadAvailable!: boolean;
}
export class ReferenceTimelineDto {
  @ApiProperty() label!: string;
  @ApiProperty() displayDate!: string;
  @ApiPropertyOptional() state?: string;
}
export class ReferenceProductDto {
  @ApiProperty() description!: string;
  @ApiProperty() category!: string;
  @ApiProperty({ format: 'date' }) created!: string;
  @ApiProperty({ format: 'date' }) updated!: string;
  @ApiProperty({ type: [ReferenceAssetDto] }) gallery!: ReferenceAssetDto[];
  @ApiProperty({ type: [CommerceKpiDto] }) kpis!: CommerceKpiDto[];
}
export class ReferenceInventoryDto {
  @ApiProperty() selectedVariant!: string;
  @ApiProperty({ type: [String] }) variants!: string[];
  @ApiProperty() quantitiesAvailable!: boolean;
  @ApiProperty({ type: Number, nullable: true }) current!: number | null;
  @ApiProperty({ type: Number, nullable: true }) reserved!: number | null;
  @ApiProperty({ type: Number, nullable: true }) available!: number | null;
  @ApiProperty({ type: Number, nullable: true }) valuationUnitCents!: number | null;
  @ApiProperty({ type: Number, nullable: true }) valuationCents!: number | null;
  @ApiProperty({ type: String, nullable: true }) sku!: string | null;
  @ApiProperty({ type: Number, nullable: true }) reorderPoint!: number | null;
  @ApiProperty({ type: String, format: 'date', nullable: true }) restocked!: string | null;
}
export class OrderItemDto {
  @ApiProperty() id!: string;
  @ApiProperty() sku!: string;
  @ApiProperty() product!: string;
  @ApiProperty() variant!: string;
  @ApiProperty() quantity!: number;
  @ApiProperty() unitPriceCents!: number;
  @ApiProperty() totalCents!: number;
}
export class ReferenceOrderDto {
  @ApiProperty({
    description: 'Source display time; timezone is not established by the reference.',
  })
  orderedAtDisplay!: string;
  @ApiProperty({ format: 'date' }) paymentDate!: string;
  @ApiProperty({ type: Number, nullable: true }) refundCents!: number | null;
  @ApiProperty({ type: [OrderItemDto] }) lineItems!: OrderItemDto[];
  @ApiProperty({ type: [ReferenceTimelineDto] }) timeline!: ReferenceTimelineDto[];
  @ApiProperty() carrier!: string;
  @ApiProperty() trackingNumber!: string;
  @ApiProperty({ format: 'date' }) estimatedDelivery!: string;
  @ApiProperty({ format: 'date' }) actualDelivery!: string;
  @ApiProperty() shippingAddress!: string;
  @ApiProperty() customerId!: string;
  @ApiProperty() customerEmail!: string;
  @ApiProperty() paymentMethod!: string;
  @ApiProperty() transactionId!: string;
  @ApiProperty() processor!: string;
  @ApiProperty() returnsStatus!: string;
}
export class ReferenceReturnDto {
  @ApiProperty({
    description: 'Source display time; timezone is not established by the reference.',
  })
  requestedAtDisplay!: string;
  @ApiProperty() refundCents!: number;
  @ApiProperty() items!: number;
  @ApiProperty() condition!: string;
  @ApiProperty({ type: [ReferenceAssetDto] }) photos!: ReferenceAssetDto[];
  @ApiProperty() inspectorNotes!: string;
  @ApiProperty() responseDate!: string;
  @ApiProperty() refundMethod!: string;
  @ApiProperty() replacement!: string;
  @ApiProperty() merchantDecision!: string;
  @ApiProperty() merchantNotes!: string;
  @ApiProperty() customerId!: string;
  @ApiProperty() customerEmail!: string;
  @ApiProperty({ type: [OrderItemDto] }) lineItems!: OrderItemDto[];
  @ApiProperty({ type: [ReferenceTimelineDto] }) timeline!: ReferenceTimelineDto[];
}
export class ReferenceConversationDto {
  @ApiProperty() title!: string;
  @ApiProperty() displayDate!: string;
  @ApiProperty() status!: string;
}
export class ReferenceCustomerDto {
  @ApiProperty() phoneDisplay!: string;
  @ApiProperty() conversationStatus!: string;
  @ApiProperty({ type: [ReferenceConversationDto] })
  previousConversations!: ReferenceConversationDto[];
  @ApiProperty() displayId!: string;
  @ApiProperty({ type: [String] }) tags!: string[];
  @ApiProperty({ type: ReferenceAssetDto }) portrait!: ReferenceAssetDto;
  @ApiProperty() lifetimeValueCents!: number;
  @ApiProperty() previousQuarterCents!: number;
  @ApiProperty() averageOrderValueCents!: number;
  @ApiProperty() purchaseFrequencyDisplay!: string;
  @ApiProperty() growthDisplay!: string;
  @ApiProperty() referenceOrderCount!: number;
  @ApiProperty({ enum: [false] }) chartSeriesAvailable!: boolean;
  @ApiProperty({ enum: [false] }) externalMessagingAvailable!: boolean;
}
export class StoreDetailDto extends CommerceSampleDto {
  @ApiProperty({ type: StoreMerchantDto }) store!: StoreMerchantDto;
  @ApiProperty({ type: StoreRecordDto }) record!: StoreRecordDto;
  @ApiProperty() detailedReferenceAvailable!: boolean;
  @ApiPropertyOptional({ type: ReferenceProductDto }) product?: ReferenceProductDto;
  @ApiPropertyOptional({ type: ReferenceInventoryDto }) inventory?: ReferenceInventoryDto;
  @ApiPropertyOptional({ type: ReferenceOrderDto }) order?: ReferenceOrderDto;
  @ApiPropertyOptional({ type: ReferenceReturnDto }) returnRequest?: ReferenceReturnDto;
  @ApiPropertyOptional({ type: ReferenceCustomerDto }) customer?: ReferenceCustomerDto;
}
export class StoreHistoryItemDto {
  @ApiProperty() id!: string;
  @ApiProperty({ format: 'date' }) date!: string;
  @ApiProperty() actor!: string;
  @ApiProperty() reason!: string;
  @ApiPropertyOptional() adjustment?: string;
  @ApiPropertyOptional() change?: number;
  @ApiPropertyOptional() total?: number;
  @ApiPropertyOptional({ type: Number, nullable: true }) previousCents?: number | null;
  @ApiPropertyOptional() nextCents?: number;
}
export class StoreHistoryPageDto extends CommerceSampleDto {
  @ApiProperty() available!: boolean;
  @ApiProperty({ type: [StoreHistoryItemDto] }) items!: StoreHistoryItemDto[];
  @ApiProperty({ type: CommercePaginationDto }) pagination!: CommercePaginationDto;
}
export class CustomerPurchaseDto {
  @ApiProperty() id!: string;
  @ApiProperty({ format: 'date' }) date!: string;
  @ApiProperty() items!: number;
  @ApiProperty() cents!: number;
  @ApiProperty() status!: string;
}
export class CustomerPurchasePageDto extends CommerceSampleDto {
  @ApiProperty() available!: boolean;
  @ApiProperty({ type: Number, nullable: true }) referenceOrderCount!: number | null;
  @ApiProperty({ type: [CustomerPurchaseDto] }) items!: CustomerPurchaseDto[];
  @ApiProperty({ type: CommercePaginationDto }) pagination!: CommercePaginationDto;
}
export class CustomerNoteDto {
  @ApiProperty() id!: string;
  @ApiProperty() text!: string;
  @ApiProperty() author!: string;
  @ApiProperty({ description: 'Source display date, not a verified audit timestamp.' })
  date!: string;
}
export class CustomerNotesPageDto extends CommerceSampleDto {
  @ApiProperty() available!: boolean;
  @ApiProperty({ type: [CustomerNoteDto] }) items!: CustomerNoteDto[];
  @ApiProperty({ type: CommercePaginationDto }) pagination!: CommercePaginationDto;
}
export class CustomerMessageDto {
  @ApiProperty() id!: string;
  @ApiProperty() author!: string;
  @ApiProperty() text!: string;
  @ApiProperty() time!: string;
  @ApiProperty() outgoing!: boolean;
}
export class CustomerConversationDto extends CommerceSampleDto {
  @ApiProperty() available!: boolean;
  @ApiProperty({ enum: ['messages', 'notes'] }) kind!: string;
  @ApiProperty({ enum: [false] }) deliveryAvailable!: boolean;
  @ApiProperty({ type: [CustomerMessageDto] }) items!: CustomerMessageDto[];
}
export class StoreSegmentDto {
  @ApiPropertyOptional() id?: string;
  @ApiProperty() name!: string;
  @ApiProperty() rule!: string;
  @ApiProperty() value!: string;
  @ApiProperty({ type: Number, nullable: true }) count!: number | null;
  @ApiProperty() countAvailable!: boolean;
}
export class StoreSegmentsDto extends CommerceSampleDto {
  @ApiProperty({ type: [StoreSegmentDto] }) items!: StoreSegmentDto[];
  @ApiProperty() explanation!: string;
}
export class CommercePreviewDto extends CommerceSampleDto {
  @ApiProperty({ enum: ['VALIDATED_PREVIEW'] }) status!: string;
  @ApiProperty({ enum: [false] }) applied!: boolean;
  @ApiProperty({ enum: [false] }) deliveryAttempted!: boolean;
  @ApiProperty() action!: string;
  @ApiProperty() recordId!: string;
  @ApiPropertyOptional() proposedStatus?: string;
  @ApiPropertyOptional() current?: number;
  @ApiPropertyOptional() reserved?: number;
  @ApiPropertyOptional() available?: number;
  @ApiPropertyOptional() change?: number;
  @ApiPropertyOptional({ type: [StoreSegmentDto] }) segments?: StoreSegmentDto[];
}
export class StoreArtifactDto extends CommerceSampleDto {
  @ApiProperty({ enum: ['csv', 'pdf'] }) format!: string;
  @ApiProperty() binaryAvailable!: boolean;
  @ApiPropertyOptional() fileName?: string;
  @ApiPropertyOptional() contentType?: string;
  @ApiPropertyOptional() content?: string;
  @ApiPropertyOptional({ type: StoreDetailDto }) printModel?: StoreDetailDto;
}
export class SubscriptionPlanDto {
  @ApiProperty() id!: string;
  @ApiProperty() name!: string;
  @ApiProperty() cents!: number;
  @ApiProperty() billing!: string;
  @ApiProperty() merchants!: number;
  @ApiProperty() features!: number;
  @ApiProperty() status!: string;
  @ApiProperty({ format: 'date' }) updated!: string;
}
export class SubscriptionOverviewDto extends CommerceSampleDto {
  @ApiProperty({ type: [CommerceKpiDto] }) kpis!: CommerceKpiDto[];
  @ApiProperty({ enum: [false] }) billingAvailable!: boolean;
  @ApiProperty({ enum: [false] }) planEditingAvailable!: boolean;
  @ApiProperty({ enum: [false] }) featureConfigurationAvailable!: boolean;
}
export class SubscriptionPageDto extends CommerceSampleDto {
  @ApiProperty({ type: [SubscriptionPlanDto] }) items!: SubscriptionPlanDto[];
  @ApiProperty({ type: CommercePaginationDto }) pagination!: CommercePaginationDto;
}
export class SubscriptionDetailDto extends CommerceSampleDto {
  @ApiProperty({ type: SubscriptionPlanDto }) plan!: SubscriptionPlanDto;
  @ApiProperty() totalReferenceFeatures!: number;
  @ApiProperty({ enum: [false] }) featureDefinitionsAvailable!: boolean;
  @ApiProperty({ enum: [false] }) billingAvailable!: boolean;
}

export class StoreFilterOptionDto {
  @ApiProperty() key!: string;
  @ApiProperty() label!: string;
  @ApiProperty() placeholder!: string;
  @ApiProperty({ type: [String] }) options!: string[];
}
export class StoreFilterOptionsDto extends CommerceSampleDto {
  @ApiProperty({ type: [StoreFilterOptionDto] }) filters!: StoreFilterOptionDto[];
  @ApiProperty({ type: [String] }) ranges!: string[];
  @ApiProperty({ enum: [false] }) predicatesAppliedToKpis!: boolean;
}
