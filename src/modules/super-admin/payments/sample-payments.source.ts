import { Injectable } from '@nestjs/common';
import {
  paymentReference,
  settlementItems,
  transactionHistory,
  settlementHistory,
} from './data/payments.js';
import { pendingPayments, refundPayments, chargebackPayments } from './data/payment-operations.js';
import { failedPayments } from './data/failed-payments.js';
import { riskFlags } from './data/payment-risk.js';
import type { PaymentSnapshot, PaymentsDataSource } from './payments.types.js';
const reference: PaymentSnapshot = {
  sections: {
    ...paymentReference,
    pending: pendingPayments,
    refunds: refundPayments,
    chargebacks: chargebackPayments,
    failed: failedPayments,
  },
  riskFlags,
  settlementItems,
  transactionHistory,
  settlementHistory,
};
@Injectable()
export class SamplePaymentsSource implements PaymentsDataSource {
  snapshot(): PaymentSnapshot {
    return structuredClone(reference);
  }
}
