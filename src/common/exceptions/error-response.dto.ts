import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
export class MachineErrorDto {
  @ApiProperty({ example: 'VALIDATION_ERROR' }) code!: string;
  @ApiProperty({ example: 'The request contains invalid data.' }) message!: string;
  @ApiPropertyOptional({
    type: 'object',
    additionalProperties: { type: 'array', items: { type: 'string' } },
  })
  fields?: Record<string, string[]>;
  @ApiPropertyOptional({ minimum: 1 }) retryAfter?: number;
}
export class ErrorResponseDto {
  @ApiProperty({ enum: [false] }) success!: boolean;
  @ApiProperty({ type: MachineErrorDto }) error!: MachineErrorDto;
  @ApiProperty() requestId!: string;
}
