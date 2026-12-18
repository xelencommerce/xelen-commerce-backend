import { ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsIn, IsInt, IsOptional, IsString, Matches, Max, MaxLength, Min } from 'class-validator';
export class PaymentsQueryDto {
  @ApiPropertyOptional({ default: 1, minimum: 1, maximum: 100000 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100000)
  page = 1;
  @ApiPropertyOptional({ default: 10, enum: [9, 10, 25, 50, 100] })
  @IsOptional()
  @Type(() => Number)
  @IsIn([9, 10, 25, 50, 100])
  pageSize = 10;
  @ApiPropertyOptional({ maxLength: 200 }) @IsOptional() @IsString() @MaxLength(200) q?: string;
  @ApiPropertyOptional({ description: 'Pipe-separated exact merchant names', maxLength: 2000 })
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  merchants?: string;
  @ApiPropertyOptional({ description: 'Pipe-separated exact customer names', maxLength: 2000 })
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  customers?: string;
  @ApiPropertyOptional({ description: 'Pipe-separated exact statuses', maxLength: 500 })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  statuses?: string;
  @ApiPropertyOptional({ description: 'Pipe-separated payment methods', maxLength: 500 })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  methods?: string;
  @ApiPropertyOptional({ description: 'Pipe-separated exact reasons', maxLength: 2000 })
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  reasons?: string;
  @ApiPropertyOptional({ description: 'Pipe-separated risk flag types', maxLength: 500 })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  flagTypes?: string;
  @ApiPropertyOptional({ description: 'Pipe-separated risk severity names', maxLength: 100 })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  severities?: string;
  @ApiPropertyOptional({
    description: 'Minimum USD amount in integer cents',
    minimum: 0,
    maximum: 1000000000000,
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(1000000000000)
  minimum?: number;
  @ApiPropertyOptional({
    description: 'Maximum USD amount in integer cents',
    minimum: 0,
    maximum: 1000000000000,
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(1000000000000)
  maximum?: number;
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
  @ApiPropertyOptional({ format: 'date' })
  @IsOptional()
  @IsString()
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  resolvedFrom?: string;
  @ApiPropertyOptional({ format: 'date' })
  @IsOptional()
  @IsString()
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  resolvedTo?: string;
  @ApiPropertyOptional({
    enum: [
      'amount',
      'fees',
      'status',
      'timestamp',
      'merchant',
      'customer',
      'reason',
      'initiatedBy',
      'pendingMinutes',
      'resolutionMinutes',
      'id',
    ],
  })
  @IsOptional()
  @IsIn([
    'amount',
    'fees',
    'status',
    'timestamp',
    'merchant',
    'customer',
    'reason',
    'initiatedBy',
    'pendingMinutes',
    'resolutionMinutes',
    'id',
  ])
  sort?:
    | 'amount'
    | 'fees'
    | 'status'
    | 'timestamp'
    | 'merchant'
    | 'customer'
    | 'reason'
    | 'initiatedBy'
    | 'pendingMinutes'
    | 'resolutionMinutes'
    | 'id';
  @ApiPropertyOptional({ enum: ['asc', 'desc'], default: 'asc' })
  @IsOptional()
  @IsIn(['asc', 'desc'])
  direction: 'asc' | 'desc' = 'asc';
}
export class DailyReportQueryDto {
  @ApiPropertyOptional({
    format: 'date',
    default: '2027-07-15',
    description: 'Selection only; Figma figures remain fixed.',
  })
  @IsOptional()
  @IsString()
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  date = '2027-07-15';
}

export class ExtendedReportQueryDto {
  @ApiPropertyOptional({
    format: 'date',
    description: 'UTC selection; fixed Figma figures do not recalculate.',
  })
  @IsOptional()
  @IsString()
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  start?: string;
  @ApiPropertyOptional({ format: 'date' })
  @IsOptional()
  @IsString()
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  end?: string;
  @ApiPropertyOptional({
    maxLength: 200,
    description: 'Exact sample merchant, settlement/profitability only.',
  })
  @IsOptional()
  @IsString()
  @MaxLength(200)
  merchant?: string;
  @ApiPropertyOptional({ type: Number, minimum: 1, maximum: 100000, default: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100000)
  page = 1;
  @ApiPropertyOptional({ type: Number, enum: [5, 10, 25, 50, 100], default: 10 })
  @IsOptional()
  @Type(() => Number)
  @IsIn([5, 10, 25, 50, 100])
  pageSize = 10;
}
