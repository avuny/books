/**
 * Vendor-bill form payload. Pure functions — no I/O, unit-testable.
 * Validates the "create from receipt" input with the contracts schema
 * (the same schema the server validates with). Failures come back per
 * field so the form can highlight the field instead of showing one
 * form-level string.
 */
import {
  CreateVendorBillFromReceiptSchema,
  type CreateVendorBillFromReceiptInput,
} from '@avuny/contracts/vendor-bill';
import { isValidDateString } from '../../purchase-order-module/lib/format-money';
import {
  zodIssuesToFieldIssues,
  type FieldValidationResult,
} from '../../../lib/validation';

export interface VendorBillFromReceiptDraft {
  vendorId: string | null;
  receiptId: string | null;
  supplierInvoiceNumber: string;
  invoiceDate: string;
  dueDate: string;
  paymentTermId: string | null;
  notes: string;
}

export function buildVendorBillFromReceiptInput(
  draft: VendorBillFromReceiptDraft,
): FieldValidationResult<CreateVendorBillFromReceiptInput> {
  const issues: { field: string; message: string }[] = [];
  if (!draft.vendorId) {
    issues.push({ field: 'vendorId', message: 'required' });
  }
  if (!draft.receiptId) {
    issues.push({ field: 'receiptId', message: 'required' });
  }
  if (!isValidDateString(draft.invoiceDate)) {
    issues.push({ field: 'invoiceDate', message: 'required' });
  }
  if (
    draft.dueDate.trim() !== '' &&
    !isValidDateString(draft.dueDate.trim())
  ) {
    issues.push({ field: 'dueDate', message: 'required' });
  }
  if (issues.length > 0) {
    return { ok: false, issues };
  }

  const parsed = CreateVendorBillFromReceiptSchema.safeParse({
    purchaseReceiptId: draft.receiptId,
    supplierInvoiceNumber: draft.supplierInvoiceNumber.trim() || null,
    invoiceDate: draft.invoiceDate.trim(),
    dueDate: draft.dueDate.trim() || null,
    paymentTermId: draft.paymentTermId || null,
    notes: draft.notes.trim() || null,
  });
  if (!parsed.success) {
    const mapped = zodIssuesToFieldIssues(parsed.error.issues).map((issue) => {
      if (issue.field === 'purchaseReceiptId') {
        return { field: 'receiptId', message: issue.message };
      }
      return issue;
    });
    return { ok: false, issues: mapped };
  }
  return { ok: true, data: parsed.data };
}
