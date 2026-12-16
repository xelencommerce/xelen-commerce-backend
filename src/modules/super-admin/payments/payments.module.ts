import { Module } from '@nestjs/common';
import { PaymentsController } from './payments.controller.js';
import { PaymentsService } from './payments.service.js';
import { SamplePaymentsSource } from './sample-payments.source.js';
import { PAYMENTS_DATA_SOURCE } from './payments.types.js';
@Module({
  controllers: [PaymentsController],
  providers: [PaymentsService, { provide: PAYMENTS_DATA_SOURCE, useClass: SamplePaymentsSource }],
})
export class PaymentsModule {}
