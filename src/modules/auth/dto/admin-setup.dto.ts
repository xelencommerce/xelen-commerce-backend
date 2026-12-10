import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, IsString, Length, MaxLength } from 'class-validator';
import { TokenDto } from './auth.dto.js';
export class AdminSetupAcceptDto extends TokenDto {
  @ApiProperty({
    format: 'password',
    minLength: 1,
    maxLength: 128,
    description: 'Current password for MFA reset; new policy-compliant password for an invitation.',
  })
  @IsString()
  @Length(1, 128)
  password!: string;
  @ApiPropertyOptional({
    format: 'password',
    maxLength: 128,
    description: 'Required to match the new password for invitations.',
  })
  @IsOptional()
  @IsString()
  @MaxLength(128)
  confirmPassword?: string;
}
export class AdminSetupContextDto {
  @ApiProperty() maskedEmail!: string;
  @ApiProperty({ enum: ['CREATE', 'CONFIRM'] }) passwordAction!: 'CREATE' | 'CONFIRM';
  @ApiProperty({ description: 'Remaining invitation lifetime in seconds, at most 86400.' })
  expiresIn!: number;
}
