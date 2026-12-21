import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsIn, IsInt, IsOptional, IsString, Matches, Max, MaxLength, Min } from 'class-validator';
import { storeSections } from '../commerce.types.js';
export class StoreParamsDto {
  @ApiProperty({
    example: 'giant-supply',
    description: 'Catalog sample selector, never an authorized database tenant ID.',
  })
  @IsString()
  @Matches(/^[a-z0-9-]{1,80}$/)
  storeId!: string;
}
export class StoreSectionParamsDto extends StoreParamsDto {
  @ApiProperty({ enum: [...storeSections] })
  @IsIn(storeSections)
  section!: (typeof storeSections)[number];
}
export class StoreRecordParamsDto extends StoreSectionParamsDto {
  @ApiProperty({ example: 'WBH-001' }) @IsString() @Matches(/^[A-Za-z0-9-]{1,100}$/) id!: string;
}
export class StoreEntityParamsDto extends StoreParamsDto {
  @ApiProperty({ example: 'CUS-10482' }) @IsString() @Matches(/^[A-Za-z0-9-]{1,100}$/) id!: string;
}
export class PlanParamsDto {
  @ApiProperty({ example: 'basic' }) @IsString() @Matches(/^[a-z0-9-]{1,80}$/) id!: string;
}
export class CommercePageDto {
  @ApiPropertyOptional({ default: 1, minimum: 1, maximum: 100000 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100000)
  page = 1;
  @ApiPropertyOptional({ default: 10, enum: [5, 10, 25, 50, 100] })
  @IsOptional()
  @Type(() => Number)
  @IsIn([5, 10, 25, 50, 100])
  pageSize = 10;
}
export class StoreQueryDto extends CommercePageDto {
  @ApiPropertyOptional({ maxLength: 200 }) @IsOptional() @IsString() @MaxLength(200) q?: string;
  @ApiPropertyOptional({
    enum: [
      'id',
      'title',
      'status',
      'stock',
      'available',
      'date',
      'lastPurchase',
      'orders',
      'amountCents',
      'reason',
      'payment',
    ],
  })
  @IsOptional()
  @IsIn([
    'id',
    'title',
    'status',
    'stock',
    'available',
    'date',
    'lastPurchase',
    'orders',
    'amountCents',
    'reason',
    'payment',
  ])
  sort?:
    | 'id'
    | 'title'
    | 'status'
    | 'stock'
    | 'available'
    | 'date'
    | 'lastPurchase'
    | 'orders'
    | 'amountCents'
    | 'reason'
    | 'payment';
  @ApiPropertyOptional({ enum: ['asc', 'desc'], default: 'asc' })
  @IsOptional()
  @IsIn(['asc', 'desc'])
  direction: 'asc' | 'desc' = 'asc';
  @ApiPropertyOptional({
    description: 'Pipe-separated exact statuses, at most 50 values',
    maxLength: 2000,
  })
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  statuses?: string;
  @ApiPropertyOptional({
    description: 'Pipe-separated exact categories, at most 50 values',
    maxLength: 2000,
  })
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  categories?: string;
  @ApiPropertyOptional({
    description: 'Pipe-separated exact levels, at most 50 values',
    maxLength: 2000,
  })
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  levels?: string;
  @ApiPropertyOptional({
    description: 'Pipe-separated exact warehouses, at most 50 values',
    maxLength: 2000,
  })
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  warehouses?: string;
  @ApiPropertyOptional({
    description: 'Pipe-separated exact payments, at most 50 values',
    maxLength: 2000,
  })
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  payments?: string;
  @ApiPropertyOptional({
    description: 'Pipe-separated exact fulfillments, at most 50 values',
    maxLength: 2000,
  })
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  fulfillments?: string;
  @ApiPropertyOptional({
    description: 'Pipe-separated exact shipping, at most 50 values',
    maxLength: 2000,
  })
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  shipping?: string;
  @ApiPropertyOptional({
    description: 'Pipe-separated exact reasons, at most 50 values',
    maxLength: 2000,
  })
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  reasons?: string;
  @ApiPropertyOptional({
    description: 'Pipe-separated exact customers, at most 50 values',
    maxLength: 2000,
  })
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  customers?: string;
  @ApiPropertyOptional({
    description: 'Pipe-separated exact locations, at most 50 values',
    maxLength: 2000,
  })
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  locations?: string;
  @ApiPropertyOptional({
    minimum: 0,
    maximum: 1000000000000,
    description: 'Nonnegative integer; monetary amounts are USD cents.',
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(1000000000000)
  minAmountCents?: number;
  @ApiPropertyOptional({
    minimum: 0,
    maximum: 1000000000000,
    description: 'Nonnegative integer; monetary amounts are USD cents.',
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(1000000000000)
  maxAmountCents?: number;
  @ApiPropertyOptional({
    minimum: 0,
    maximum: 10000000,
    description: 'Nonnegative whole stock units.',
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(10000000)
  minStock?: number;
  @ApiPropertyOptional({
    minimum: 0,
    maximum: 10000000,
    description: 'Nonnegative whole stock units.',
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(10000000)
  maxStock?: number;
  @ApiPropertyOptional({
    minimum: 0,
    maximum: 10000000,
    description: 'Nonnegative whole order counts.',
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(10000000)
  minOrders?: number;
  @ApiPropertyOptional({
    minimum: 0,
    maximum: 10000000,
    description: 'Nonnegative whole order counts.',
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(10000000)
  maxOrders?: number;
  @ApiPropertyOptional({ format: 'date' })
  @IsOptional()
  @IsString()
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  from?: string;
  @ApiPropertyOptional({ format: 'date' })
  @IsOptional()
  @IsString()
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  to?: string;
}
export class StoreDetailQueryDto {
  @ApiPropertyOptional({
    enum: ['Black', 'White', 'Gray', 'Blue', 'Orange'],
    description:
      'Inventory variant only. Quantities for non-Black reference variants are unavailable.',
  })
  @IsOptional()
  @IsIn(['Black', 'White', 'Gray', 'Blue', 'Orange'])
  variant?: string;
}
export class StoreHistoryQueryDto extends CommercePageDto {
  @ApiPropertyOptional({ enum: ['asc', 'desc'], default: 'desc' })
  @IsOptional()
  @IsIn(['asc', 'desc'])
  direction: 'asc' | 'desc' = 'desc';
}
export class StoreConversationQueryDto {
  @ApiPropertyOptional({ enum: ['messages', 'notes'], default: 'messages' })
  @IsOptional()
  @IsIn(['messages', 'notes'])
  kind: 'messages' | 'notes' = 'messages';
}
export class StoreExportQueryDto {
  @ApiPropertyOptional({
    enum: ['csv', 'pdf'],
    default: 'csv',
    description: 'PDF returns a labelled client-print model, never a binary PDF.',
  })
  @IsOptional()
  @IsIn(['csv', 'pdf'])
  format: 'csv' | 'pdf' = 'csv';
}
export class SubscriptionQueryDto extends CommercePageDto {
  @ApiPropertyOptional({ maxLength: 200 }) @IsOptional() @IsString() @MaxLength(200) q?: string;
  @ApiPropertyOptional({ enum: ['Active', 'Inactive'] })
  @IsOptional()
  @IsIn(['Active', 'Inactive'])
  status?: string;
  @ApiPropertyOptional({ enum: ['name', 'cents', 'updated'] })
  @IsOptional()
  @IsIn(['name', 'cents', 'updated'])
  sort?: 'name' | 'cents' | 'updated';
  @ApiPropertyOptional({ enum: ['asc', 'desc'], default: 'asc' })
  @IsOptional()
  @IsIn(['asc', 'desc'])
  direction: 'asc' | 'desc' = 'asc';
}

export class CustomerPurchasesQueryDto extends CommercePageDto {
  @ApiPropertyOptional({ enum: ['cents'] }) @IsOptional() @IsIn(['cents']) sort?: 'cents';
  @ApiPropertyOptional({ enum: ['asc', 'desc'], default: 'asc' })
  @IsOptional()
  @IsIn(['asc', 'desc'])
  direction: 'asc' | 'desc' = 'asc';
}
