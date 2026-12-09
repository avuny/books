/**
 * Vendor-payment form payload. Pure functions — no I/O, unit-testable.
 * Validates the record-payment input with the contracts schema (the
 * same schema the server validates with). Failures come back per
 * field so the form can highlight the field instead of showing one
 * form-level string.
 */
import {
  CreateVendorPaymentSchema,
  type CreateVendorPaymentInput,
  type VendorPaymentAllocationInput,
  type VendorPaymentMethod,
} from '@avuny/contracts/vendor-payment';
import { isValidDateString } from '../../purchase-order-module/lib/format-money';
import {
  formIssue,
  zodIssuesToFieldIssues,
  type FieldValidationResult,
} from '../../../lib/validation';

/** One added allocation, as the form holds it (major-unit amount as typed). */
export interface VendorPaymentAllocationDraft {
  billId: string;
  currency: string;
  amountMajor: string;
}

export interface VendorPaymentDraft {
  vendorId: string | null;
  paymentDate: string;
  method: VendorPaymentMethod;
  reference: string;
  notes: string;
  allocations: VendorPaymentAllocationDraft[];
}

export function buildVendorPaymentInput(
  draft: VendorPaymentDraft,
  toMinor: (amountMajor: string, currency: string) => string | null,
): FieldValidationResult<CreateVendorPaymentInput> {
  const issues: { field: string; message: string }[] = [];
  if (!draft.vendorId) {
    issues.push({ field: 'vendorId', message: 'required' });
  }
  if (!isValidDateString(draft.paymentDate)) {
    issues.push({ field: 'paymentDate', message: 'required' });
  }
  if (draft.allocations.length === 0) {
    issues.push(formIssue('no-allocations'));
  }
  if (issues.length > 0) {
    return { ok: false, issues };
  }

  const allocations: VendorPaymentAllocationInput[] = [];
  for (const [index, allocation] of draft.allocations.entries()) {
    const amountMinor = toMinor(allocation.amountMajor, allocation.currency);
    if (amountMinor === null || BigInt(amountMinor) <= 0n) {
      return {
        ok: false,
        issues: [{ field: `allocations.${index}`, message: 'amount-invalid' }],
      };
    }
    allocations.push({ vendorBillId: allocation.billId, amountMinor });
  }

  const parsed = CreateVendorPaymentSchema.safeParse({
    partyId: draft.vendorId,
    paymentDate: draft.paymentDate.trim(),
    method: draft.method,
    referenceNumber: draft.reference.trim() || null,
    notes: draft.notes.trim() || null,
    allocations,
  });
  if (!parsed.success) {
    const mapped = zodIssuesToFieldIssues(parsed.error.issues).map((issue) => {
      if (issue.field === 'partyId') {
        return { field: 'vendorId', message: issue.message };
      }
      // Allocation issues land on the allocation row.
      const allocationMatch = issue.field.match(/^allocations\.(\d+)\./);
      if (allocationMatch) {
        return { field: `allocations.${allocationMatch[1]}`, message: issue.message };
      }
      return issue;
    });
    return { ok: false, issues: mapped };
  }
  return { ok: true, data: parsed.data };
}
