import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateNested,
} from 'class-validator';
const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);
export class StockPreviewDto {
  @ApiProperty({ minimum: 0, maximum: 10000000 }) @IsInt() @Min(0) @Max(10000000) current!: number;
  @ApiProperty({ minimum: 0, maximum: 10000000 }) @IsInt() @Min(0) @Max(10000000) reserved!: number;
  @ApiProperty({ maxLength: 2000, minLength: 1 })
  @Transform(trim)
  @IsString()
  @MinLength(1)
  @MaxLength(2000)
  reason!: string;
  @ApiPropertyOptional({ enum: ['Black', 'White', 'Gray', 'Blue', 'Orange'] })
  @IsOptional()
  @IsIn(['Black', 'White', 'Gray', 'Blue', 'Orange'])
  variant?: string;
}
export class ReturnPreviewDto {
  @ApiProperty({ enum: ['Approved', 'Rejected'] }) @IsIn(['Approved', 'Rejected']) decision!:
    'Approved' | 'Rejected';
}
export class TextPreviewDto {
  @ApiProperty({ maxLength: 2000, minLength: 1 })
  @Transform(trim)
  @IsString()
  @MinLength(1)
  @MaxLength(2000)
  text!: string;
}
export class SegmentPreviewDto {
  @ApiPropertyOptional() @IsOptional() @IsString() @Matches(/^[A-Za-z0-9-]{1,100}$/) id?: string;
  @ApiProperty({ maxLength: 80, minLength: 1 })
  @Transform(trim)
  @IsString()
  @MinLength(1)
  @MaxLength(80)
  name!: string;
  @ApiProperty({ enum: ['Spent over', 'Purchased category', 'Inactive for'] })
  @IsIn(['Spent over', 'Purchased category', 'Inactive for'])
  rule!: 'Spent over' | 'Purchased category' | 'Inactive for';
  @ApiProperty({
    maxLength: 80,
    description:
      'Spent over: USD decimal amount, max two decimal places. Inactive for: whole days. Category: supplied label, counts unavailable.',
  })
  @Transform(trim)
  @IsString()
  @MinLength(1)
  @MaxLength(80)
  value!: string;
}
export class SegmentsPreviewDto {
  @ApiProperty({ type: [SegmentPreviewDto], maxItems: 20 })
  @IsArray()
  @ArrayMaxSize(20)
  @ValidateNested({ each: true })
  @Type(() => SegmentPreviewDto)
  segments!: SegmentPreviewDto[];
}
export class RemovePreviewDto {
  @ApiProperty({ enum: ['remove'] }) @IsIn(['remove']) action!: 'remove';
}
