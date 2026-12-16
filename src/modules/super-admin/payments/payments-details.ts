import type { PaymentRow, PaymentSnapshot, RiskFlag } from './payments.types.js';
export function recordDetails(row: PaymentRow, source: PaymentSnapshot) {
  const transaction = row.kind === 'ledger' && row.id === 'TXN-89453';
  const settlement = row.kind === 'settlements' && row.id === 'STL-88453';
  return {
    record: row,
    referenceDetailsAvailable: transaction || settlement,
    overview: {
      amountCents: row.amount,
      feesCents: transaction ? 992 : (row.fees ?? null),
      netCents: transaction ? 33208 : (row.net ?? null),
      processingFeeRateBasisPoints: transaction ? 290 : null,
      referenceId: transaction ? 'REF-APX-89460-2027' : null,
      occurredAt: row.timestamp,
      processingTime: settlement ? '17h (2 business days)' : null,
      batchReference: settlement ? 'BATCH-APX-88453-2027' : null,
    },
    merchant: {
      name: row.merchant,
      profileReference: row.merchant === 'Apex Retail Solutions' ? 'REF-MERCHANT-0001' : null,
      accountReference: row.merchant === 'Apex Retail Solutions' ? 'ACC-B829-014' : null,
    },
    customer: row.customer
      ? { name: row.customer, email: transaction ? 'emma.wilson@email.com' : null }
      : null,
    associatedOrder: transaction
      ? { id: 'ORD-8842', items: 3, totalCents: 34200, status: 'Fulfilled' }
      : null,
    bank: settlement
      ? {
          name: 'First National Bank',
          accountHolder: 'Apex Retail Solutions Ltd',
          accountNumber: '****4821',
          sortCode: '**-**-42',
          iban: '****7821',
          status: 'Deposited',
        }
      : null,
    feeBreakdown: settlement
      ? [
          { label: 'Platform fee', amountCents: 9568, rateBasisPoints: 212 },
          { label: 'Payment processing', amountCents: 2825, rateBasisPoints: 63 },
          { label: 'Currency conversion', amountCents: 0, rateBasisPoints: null },
          { label: 'Chargeback reserve', amountCents: 715, rateBasisPoints: 16 },
          { label: 'Total fees', amountCents: 13108, rateBasisPoints: 290 },
        ]
      : null,
    timeline: (transaction
      ? source.transactionHistory
      : settlement
        ? source.settlementHistory
        : []
    ).map(([label, date]) => ({ label: label!, displayDate: date! })),
    attachedRiskFlags: transaction
      ? [
          {
            subject: 'Card: Visa •••• 4242',
            severity: 'Critical',
            description: 'Same card used at 4 merchants within 10 minutes',
            displayAge: '2m ago',
          },
          {
            subject: 'Customer: Emma Wilson',
            severity: 'High',
            description: 'Billing and shipping countries do not match',
            displayAge: '15m ago',
          },
        ]
      : [],
    relatedTransactionsAvailable: settlement,
    note: 'Independent Figma examples; overview, fee and itemised values are not a reconciled financial statement. Missing details remain null.',
  };
}
export function flagDetails(flag: RiskFlag) {
  const complete = flag.id === 'FLG-9021';
  return {
    flag,
    referenceDetailsAvailable: complete,
    thresholdDescription: complete ? '12.4% refund rate (threshold 8%)' : null,
    merchant: {
      name: flag.merchant,
      profileReference: flag.merchant === 'Apex Retail Solutions' ? 'REF-MERCHANT-0001' : null,
      accountReference: flag.merchant === 'Apex Retail Solutions' ? 'ACC-B829-014' : null,
    },
    riskProfile: complete
      ? {
          score: 72,
          maximumScore: 100,
          totalFlags30Days: 3,
          previousDismissed: 1,
          previousResolved: 1,
          accountStatus: 'Active',
        }
      : null,
    timeline: complete
      ? [
          { label: 'Flag triggered', displayDate: '15 Jul 2027, 09:34:12' },
          { label: 'Auto-notification sent to merchant', displayDate: '15 Jul 2027, 09:35:02' },
          { label: 'Assigned to compliance manager', displayDate: '15 Jul 2027, 10:00:00' },
        ]
      : [],
    relatedTransactionsAvailable: complete,
    note: 'Sample history only; no compliance action or notification has taken place.',
  };
}
