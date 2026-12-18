import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { paymentSections } from '../payments.types.js';
export class SampleResponseDto {
  @ApiProperty({ enum: ['FIGMA_SAMPLE'] }) dataSource!: string;
  @ApiProperty({ enum: [true] }) isSample!: boolean;
  @ApiProperty({ enum: ['USD'] }) currency!: string;
  @ApiProperty({ example: 'integer USD cents' }) moneyEncoding!: string;
  @ApiProperty({ enum: [false] }) persistent!: boolean;
}
export class SamplePaymentRowDto {
  @ApiProperty() id!: string;
  @ApiProperty({ enum: [...paymentSections] }) kind!: string;
  @ApiProperty() merchant!: string;
  @ApiProperty({ description: 'USD integer cents', example: 34200 }) amount!: number;
  @ApiProperty() status!: string;
  @ApiProperty({ description: 'UTC date or ISO timestamp' }) timestamp!: string;
  @ApiPropertyOptional() customer?: string;
  @ApiPropertyOptional() method?: string;
  @ApiPropertyOptional() fees?: number;
  @ApiPropertyOptional() net?: number;
  @ApiPropertyOptional() originalTransaction?: string;
  @ApiPropertyOptional() reason?: string;
  @ApiPropertyOptional() initiatedBy?: string;
  @ApiPropertyOptional() pendingMinutes?: number;
  @ApiPropertyOptional() resolutionMinutes?: number;
  @ApiPropertyOptional() resolvedAt?: string;
}
export class PaymentPaginationDto {
  @ApiProperty() page!: number;
  @ApiProperty() pageSize!: number;
  @ApiProperty() total!: number;
  @ApiProperty() totalPages!: number;
}
export class SamplePaymentPageDto extends SampleResponseDto {
  @ApiProperty({ type: [SamplePaymentRowDto] }) items!: SamplePaymentRowDto[];
  @ApiProperty({ type: PaymentPaginationDto }) pagination!: PaymentPaginationDto;
}
export class MerchantReferenceDto {
  @ApiProperty() name!: string;
  @ApiProperty({
    type: String,
    nullable: true,
    description: 'Frontend sample reference, never a real merchant UUID.',
  })
  profileReference!: string | null;
  @ApiProperty({ type: String, nullable: true }) accountReference!: string | null;
}
export class PaymentOverviewDto {
  @ApiProperty() amountCents!: number;
  @ApiProperty({ type: Number, nullable: true }) feesCents!: number | null;
  @ApiProperty({ type: Number, nullable: true }) netCents!: number | null;
  @ApiProperty({ type: Number, nullable: true }) processingFeeRateBasisPoints!: number | null;
  @ApiProperty({ type: String, nullable: true }) referenceId!: string | null;
  @ApiProperty() occurredAt!: string;
  @ApiProperty({ type: String, nullable: true }) processingTime!: string | null;
  @ApiProperty({ type: String, nullable: true }) batchReference!: string | null;
}
export class TimelineItemDto {
  @ApiProperty() label!: string;
  @ApiProperty() displayDate!: string;
}
export class SampleCustomerDto {
  @ApiProperty() name!: string;
  @ApiProperty({ type: String, nullable: true }) email!: string | null;
}
export class SampleOrderDto {
  @ApiProperty() id!: string;
  @ApiProperty() items!: number;
  @ApiProperty() totalCents!: number;
  @ApiProperty() status!: string;
}
export class SampleBankDto {
  @ApiProperty() name!: string;
  @ApiProperty() accountHolder!: string;
  @ApiProperty() accountNumber!: string;
  @ApiProperty() sortCode!: string;
  @ApiProperty() iban!: string;
  @ApiProperty() status!: string;
}
export class SampleFeeDto {
  @ApiProperty() label!: string;
  @ApiProperty() amountCents!: number;
  @ApiProperty({ type: Number, nullable: true }) rateBasisPoints!: number | null;
}
export class AttachedRiskDto {
  @ApiProperty() subject!: string;
  @ApiProperty() severity!: string;
  @ApiProperty() description!: string;
  @ApiProperty() displayAge!: string;
}
export class SamplePaymentDetailDto extends SampleResponseDto {
  @ApiProperty({ type: SamplePaymentRowDto }) record!: SamplePaymentRowDto;
  @ApiProperty() referenceDetailsAvailable!: boolean;
  @ApiProperty({ type: PaymentOverviewDto }) overview!: PaymentOverviewDto;
  @ApiProperty({ type: MerchantReferenceDto }) merchant!: MerchantReferenceDto;
  @ApiProperty({ type: SampleCustomerDto, nullable: true }) customer!: SampleCustomerDto | null;
  @ApiProperty({ type: SampleOrderDto, nullable: true }) associatedOrder!: SampleOrderDto | null;
  @ApiProperty({ type: SampleBankDto, nullable: true }) bank!: SampleBankDto | null;
  @ApiProperty({ type: [SampleFeeDto], nullable: true }) feeBreakdown!: SampleFeeDto[] | null;
  @ApiProperty({ type: [TimelineItemDto] }) timeline!: TimelineItemDto[];
  @ApiProperty({ type: [AttachedRiskDto] }) attachedRiskFlags!: AttachedRiskDto[];
  @ApiProperty() relatedTransactionsAvailable!: boolean;
  @ApiProperty() note!: string;
}
export class SampleRelatedPageDto extends SamplePaymentPageDto {
  @ApiProperty() available!: boolean;
}
export class SampleRiskFlagDto {
  @ApiProperty() id!: string;
  @ApiProperty() merchant!: string;
  @ApiProperty() type!: string;
  @ApiProperty({ enum: ['Critical', 'High', 'Medium'] }) severity!: string;
  @ApiProperty() trigger!: string;
  @ApiProperty() timestamp!: string;
  @ApiProperty({ enum: ['Open', 'Under review', 'Dismissed'] }) status!: string;
}
export class SampleRiskSummaryDto {
  @ApiProperty() active!: number;
  @ApiProperty() critical!: number;
  @ApiProperty() review!: number;
}
export class SampleRiskPageDto extends SampleResponseDto {
  @ApiProperty({ type: [SampleRiskFlagDto] }) items!: SampleRiskFlagDto[];
  @ApiProperty({ type: PaymentPaginationDto }) pagination!: PaymentPaginationDto;
  @ApiProperty({ type: SampleRiskSummaryDto }) summary!: SampleRiskSummaryDto;
}
export class SampleRiskProfileDto {
  @ApiProperty() score!: number;
  @ApiProperty() maximumScore!: number;
  @ApiProperty() totalFlags30Days!: number;
  @ApiProperty() previousDismissed!: number;
  @ApiProperty() previousResolved!: number;
  @ApiProperty() accountStatus!: string;
}
export class SampleRiskDetailDto extends SampleResponseDto {
  @ApiProperty({ type: SampleRiskFlagDto }) flag!: SampleRiskFlagDto;
  @ApiProperty() referenceDetailsAvailable!: boolean;
  @ApiProperty({ type: String, nullable: true }) thresholdDescription!: string | null;
  @ApiProperty({ type: MerchantReferenceDto }) merchant!: MerchantReferenceDto;
  @ApiProperty({ type: SampleRiskProfileDto, nullable: true })
  riskProfile!: SampleRiskProfileDto | null;
  @ApiProperty({ type: [TimelineItemDto] }) timeline!: TimelineItemDto[];
  @ApiProperty() relatedTransactionsAvailable!: boolean;
  @ApiProperty() note!: string;
}
export class SampleSectionDto {
  @ApiProperty({ enum: [...paymentSections] }) section!: string;
  @ApiProperty() total!: number;
  @ApiProperty({ type: [String] }) merchants!: string[];
  @ApiProperty({ type: [String] }) customers!: string[];
  @ApiProperty({ type: [String] }) statuses!: string[];
  @ApiProperty({ type: [String] }) reasons!: string[];
  @ApiProperty({ type: [String] }) methods!: string[];
}
export class SampleCatalogDto extends SampleResponseDto {
  @ApiProperty() version!: string;
  @ApiProperty() referenceToday!: string;
  @ApiProperty({ type: [SampleSectionDto] }) sections!: SampleSectionDto[];
  @ApiProperty({ type: [String] }) refundReasons!: string[];
  @ApiProperty({ type: [Number] }) thresholdMinutes!: number[];
  @ApiProperty({ type: [String] }) riskTypes!: string[];
  @ApiProperty({ type: [String] }) riskSeverities!: string[];
}
export class SampleThresholdResponseDto extends SampleResponseDto {
  @ApiProperty() minutes!: number;
  @ApiProperty() automaticFlags!: number;
  @ApiProperty() rule!: string;
}
export class SampleArtifactDto extends SampleResponseDto {
  @ApiProperty() fileName!: string;
  @ApiProperty({ enum: ['text/csv;charset=utf-8'] }) contentType!: string;
  @ApiProperty() content!: string;
}
export class SampleActionResponseDto extends SampleResponseDto {
  @ApiProperty({ enum: ['VALIDATED_PREVIEW'] }) status!: string;
  @ApiProperty({ enum: [false] }) applied!: boolean;
  @ApiProperty() action!: string;
  @ApiProperty({ type: [String] }) affectedIds!: string[];
  @ApiProperty({ type: String, nullable: true }) proposedStatus!: string | null;
  @ApiProperty({ type: [String] }) proposedFlaggedIds!: string[];
  @ApiProperty() message!: string;
}
export class ReportCatalogItemDto {
  @ApiProperty() id!: string;
  @ApiProperty() title!: string;
  @ApiProperty() description!: string;
  @ApiProperty() available!: boolean;
}
export class SampleReportCatalogDto extends SampleResponseDto {
  @ApiProperty({ type: [ReportCatalogItemDto] }) reports!: ReportCatalogItemDto[];
}
export class SampleKpiDto {
  @ApiProperty() title!: string;
  @ApiProperty() value!: string;
  @ApiProperty() description!: string;
  @ApiPropertyOptional() tag?: string;
  @ApiPropertyOptional() direction?: string;
  @ApiPropertyOptional() tone?: string;
}
export class SampleHourlyDto {
  @ApiProperty() hour!: number;
  @ApiProperty() relativeHeightPercent!: number;
  @ApiProperty({ type: Number, nullable: true }) count!: number | null;
  @ApiProperty() isIllustrative!: boolean;
}
export class SampleSettlementMetricDto {
  @ApiProperty() label!: string;
  @ApiProperty() displayValue!: string;
}
export class SampleFlagMetricDto {
  @ApiProperty() type!: string;
  @ApiProperty() count!: number;
  @ApiProperty() change!: number;
}
export class SampleDailyReportDto extends SampleResponseDto {
  @ApiProperty() selectedDate!: string;
  @ApiProperty() referenceDate!: string;
  @ApiProperty({ enum: [false] }) recalculated!: boolean;
  @ApiProperty({ type: [SampleKpiDto] }) kpis!: SampleKpiDto[];
  @ApiProperty({ type: [SampleHourlyDto] }) hourly!: SampleHourlyDto[];
  @ApiProperty({ type: [SampleSettlementMetricDto] })
  settlementSummary!: SampleSettlementMetricDto[];
  @ApiProperty({ type: [SampleFlagMetricDto] }) flagSummary!: SampleFlagMetricDto[];
}
export class SampleReportExportDto extends SampleResponseDto {
  @ApiProperty({ enum: ['CSV_READY', 'CLIENT_PRINT_REQUIRED'] }) status!: string;
  @ApiProperty({ enum: [false] }) emailSent!: boolean;
  @ApiProperty({ type: SampleArtifactDto, nullable: true }) artifact!: SampleArtifactDto | null;
  @ApiProperty({ type: SampleDailyReportDto, nullable: true })
  printModel!: SampleDailyReportDto | null;
  @ApiProperty() message!: string;
}

export class ReportRangeDto {
  @ApiProperty({ format: 'date' }) start!: string;
  @ApiProperty({ format: 'date' }) end!: string;
}
export class ReportColumnDto {
  @ApiProperty() key!: string;
  @ApiProperty() label!: string;
  @ApiPropertyOptional() width?: number;
  @ApiPropertyOptional({ enum: ['money', 'badge', 'growth'] }) format?: string;
  @ApiPropertyOptional() mono?: boolean;
}
export class ReportTableDto {
  @ApiProperty() id!: string;
  @ApiProperty() title!: string;
  @ApiProperty({ type: [ReportColumnDto] }) columns!: ReportColumnDto[];
  @ApiProperty({
    type: 'array',
    items: { type: 'object', additionalProperties: true },
    description:
      'Typed display rows; integer *Cents fields, explicit selected columns only. Additional rows are labelled samples.',
  })
  items!: Record<string, unknown>[];
  @ApiProperty({
    type: 'object',
    properties: {
      page: { type: 'integer' },
      pageSize: { type: 'integer' },
      total: { type: 'integer' },
      totalPages: { type: 'integer' },
    },
  })
  pagination!: Record<string, number>;
}
export class SampleExtendedReportDto extends SampleResponseDto {
  @ApiProperty({ enum: ['weekly', 'monthly', 'settlement', 'profitability'] }) kind!: string;
  @ApiProperty({ type: ReportRangeDto }) selectedRange!: ReportRangeDto;
  @ApiProperty({ type: ReportRangeDto }) referenceRange!: ReportRangeDto;
  @ApiProperty({ enum: [false] }) recalculated!: boolean;
  @ApiProperty({ type: String, nullable: true }) merchant!: string | null;
  @ApiProperty({ type: [String] }) sections!: string[];
  @ApiProperty({ type: [SampleKpiDto] }) kpis!: SampleKpiDto[];
  @ApiProperty({ type: [ReportTableDto] }) tables!: ReportTableDto[];
  @ApiProperty({
    type: 'object',
    additionalProperties: true,
    nullable: true,
    description:
      'Weekly flags plus refund/chargeback rates. Missing hidden flag copy is intentionally empty.',
  })
  weeklySummary!: Record<string, unknown> | null;
  @ApiProperty({
    type: 'object',
    additionalProperties: true,
    nullable: true,
    description:
      'Monthly legend, mini metrics and illustrative chart geometry; independent source values are not reconciled.',
  })
  financialSummary!: Record<string, unknown> | null;
  @ApiProperty({
    type: 'array',
    items: { type: 'object', additionalProperties: true },
    nullable: true,
  })
  riskOverview!: Record<string, unknown>[] | null;
  @ApiProperty({
    type: 'array',
    items: { type: 'object', additionalProperties: true },
    nullable: true,
  })
  settlementTotals!: Record<string, unknown>[] | null;
}
export class SampleExtendedExportDto extends SampleResponseDto {
  @ApiProperty({ enum: ['CSV_READY', 'CLIENT_PRINT_REQUIRED'] }) status!: string;
  @ApiProperty({ enum: [false] }) emailSent!: boolean;
  @ApiProperty({ type: SampleArtifactDto, nullable: true }) artifact!: SampleArtifactDto | null;
  @ApiProperty({ type: SampleExtendedReportDto, nullable: true })
  printModel!: SampleExtendedReportDto | null;
  @ApiProperty() message!: string;
}
