import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayUnique,
  IsArray,
  IsBoolean,
  IsEmail,
  IsIn,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  MinLength,
} from 'class-validator';
import { refundReasons } from '../data/refund-reasons.js';
const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);
export class SampleRecordActionDto {
  @ApiProperty({ enum: ['flag', 'remove', 'retry', 'cancel-retry'] })
  @IsIn(['flag', 'remove', 'retry', 'cancel-retry'])
  action!: 'flag' | 'remove' | 'retry' | 'cancel-retry';
}
export class DismissSampleFlagDto {
  @ApiProperty({ minLength: 1, maxLength: 2000 })
  @Transform(trim)
  @IsString()
  @MinLength(1)
  @MaxLength(2000)
  reason!: string;
}
export class SampleThresholdDto {
  @ApiProperty({
    enum: [0, 5, 10, 15, 30, 45, 60],
    description: 'Zero disables automatic sample flags.',
  })
  @IsIn([0, 5, 10, 15, 30, 45, 60])
  minutes!: number;
  @ApiProperty() @IsBoolean() applyToAll!: boolean;
  @ApiPropertyOptional({ type: [String], maxItems: 1196 })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(1196)
  @ArrayUnique()
  @IsString({ each: true })
  @Matches(/^[A-Z0-9-]{1,80}$/, { each: true })
  recordIds?: string[];
}
export class SampleRefundDto {
  @ApiProperty({ example: 'STL-88453' })
  @IsString()
  @Matches(/^[A-Z0-9-]{1,80}$/)
  settlementId!: string;
  @ApiProperty({ example: 'TXN-89483' })
  @IsString()
  @Matches(/^[A-Z0-9-]{1,80}$/)
  transactionId!: string;
  @ApiProperty({ enum: [...refundReasons] }) @IsIn(refundReasons) reason!: string;
  @ApiProperty({ enum: ['Client', 'Merchant'] }) @IsIn(['Client', 'Merchant']) initiatedBy!:
    'Client' | 'Merchant';
  @ApiPropertyOptional({ maxLength: 2000 })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(2000)
  notes?: string;
}
export class DailyReportExportDto {
  @ApiProperty({ format: 'date', example: '2027-07-15' })
  @IsString()
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  date!: string;
  @ApiProperty({
    enum: ['csv', 'pdf'],
    description: 'PDF returns a client-print render model, not a binary PDF.',
  })
  @IsIn(['csv', 'pdf'])
  format!: 'csv' | 'pdf';
  @ApiPropertyOptional({
    description: 'Validated for the design preview only. Never queued, logged, stored or returned.',
    maxLength: 254,
  })
  @IsOptional()
  @IsEmail()
  @MaxLength(254)
  email?: string;
}
