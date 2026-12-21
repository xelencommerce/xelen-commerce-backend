import { applyDecorators, Header, type Type } from '@nestjs/common';
import { ErrorResponseDto } from '../../../common/exceptions/error-response.dto.js';
import { ApiOperation, ApiResponse } from '@nestjs/swagger';
import { ApiSuccess } from '../../../common/decorators/api-success.js';
export const CommerceResponse = (model: Type, summary: string) =>
  applyDecorators(
    Header('Cache-Control', 'no-store'),
    ApiSuccess(model),
    ApiOperation({ summary }),
    ApiResponse({
      status: 409,
      description: 'The requested sample reference or state does not support this operation.',
      type: ErrorResponseDto,
    }),
  );
