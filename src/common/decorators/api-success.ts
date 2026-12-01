import { applyDecorators, type Type } from '@nestjs/common';
import { ApiExtraModels, ApiResponse, getSchemaPath } from '@nestjs/swagger';
export const ApiSuccess = (model: Type, status = 200, alternatives: Type[] = []) =>
  applyDecorators(
    ApiExtraModels(model, ...alternatives),
    ApiResponse({
      status,
      schema: {
        type: 'object',
        required: ['success', 'data', 'meta'],
        properties: {
          success: { type: 'boolean', enum: [true] },
          data: alternatives.length
            ? { oneOf: [model, ...alternatives].map((value) => ({ $ref: getSchemaPath(value) })) }
            : { $ref: getSchemaPath(model) },
          meta: {
            type: 'object',
            required: ['requestId'],
            properties: { requestId: { type: 'string' } },
          },
        },
      },
    }),
  );
