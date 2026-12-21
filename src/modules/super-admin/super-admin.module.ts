import { CommerceModule } from './commerce/commerce.module.js';
import { Module } from '@nestjs/common';
import { PaymentsModule } from './payments/payments.module.js';
import { DashboardController } from './dashboard.controller.js';
import { DashboardService } from './dashboard.service.js';
@Module({
  imports: [PaymentsModule, CommerceModule],
  controllers: [DashboardController],
  providers: [DashboardService],
})
export class SuperAdminModule {}
