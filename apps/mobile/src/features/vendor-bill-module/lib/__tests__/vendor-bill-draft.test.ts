import { describe, expect, it } from 'vitest';
import {
  buildVendorBillFromReceiptInput,
  type VendorBillFromReceiptDraft,
} from '../vendor-bill-draft';

const base: VendorBillFromReceiptDraft = {
  vendorId: '11111111-1111-4111-8111-111111111111',
  receiptId: '22222222-2222-4222-8222-222222222222',
  supplierInvoiceNumber: 'SUP-100',
  invoiceDate: '2026-12-01',
  dueDate: '',
  paymentTermId: null,
  notes: '',
};

describe('buildVendorBillFromReceiptInput', () => {
  it('builds a valid input and runs the contracts schema', () => {
    const built = buildVendorBillFromReceiptInput(base);
    expect(built.ok).toBe(true);
    if (!built.ok) return;
    expect(built.data.purchaseReceiptId).toBe(base.receiptId);
    expect(built.data.invoiceDate).toBe('2026-12-01');
  });

  it('reports missing vendor, receipt and dates per field', () => {
    const built = buildVendorBillFromReceiptInput({
      ...base,
      vendorId: null,
      receiptId: null,
      invoiceDate: 'bad',
    });
    expect(built.ok).toBe(false);
    if (built.ok) return;
    expect(built.issues).toContainEqual({ field: 'vendorId', message: 'required' });
    expect(built.issues).toContainEqual({ field: 'receiptId', message: 'required' });
    expect(built.issues).toContainEqual({ field: 'invoiceDate', message: 'required' });
  });
});
