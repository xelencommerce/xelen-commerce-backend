import { Module } from '@nestjs/common';
import { ProductsStoreController } from './products-store.controller.js';
import { SubscriptionsController } from './subscriptions.controller.js';
import { ProductsStoreService } from './products-store.service.js';
import { SubscriptionsService } from './subscriptions.service.js';
import { CommerceSampleAccess } from './commerce-access.service.js';
import { SampleCommerceSource } from './commerce.source.js';
import { COMMERCE_DATA_SOURCE } from './commerce.types.js';
@Module({
  controllers: [ProductsStoreController, SubscriptionsController],
  providers: [
    ProductsStoreService,
    SubscriptionsService,
    CommerceSampleAccess,
    { provide: COMMERCE_DATA_SOURCE, useClass: SampleCommerceSource },
  ],
})
export class CommerceModule {}
