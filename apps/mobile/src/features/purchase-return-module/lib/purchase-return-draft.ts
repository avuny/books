/**
 * Purchase-return form payload. Pure functions — no I/O, unit-testable.
 * Validates the create-return input with the contracts schema (the
 * same schema the server validates with). Failures come back per
 * field so the form can highlight the field instead of showing one
 * form-level string. Per-line issues are keyed by the receipt line id
 * (`lines.<receiptLineId>`), which is what the form renders against.
 */
import {
  CreatePurchaseReturnSchema,
  type CreatePurchaseReturnInput,
  type PurchaseReturnAgainst,
} from '@avuny/contracts/purchase-return';
import { isValidDateString } from '../../purchase-order-module/lib/format-money';
import {
  formIssue,
  zodIssuesToFieldIssues,
  type FieldValidationResult,
} from '../../../lib/validation';
import { isPositiveQty, isQtyAtMost } from './returnable';

/** One returnable line, as the form holds it. */
export interface PurchaseReturnLineDraft {
  receiptLineId: string;
  locationId: string;
  qty: string;
  against: PurchaseReturnAgainst;
  unbilledCap: string;
  billedCap: string;
}

export interface PurchaseReturnDraft {
  returnDate: string;
  reason: string;
  notes: string;
  lines: PurchaseReturnLineDraft[];
}

export function buildPurchaseReturnInput(
  draft: PurchaseReturnDraft,
): FieldValidationResult<CreatePurchaseReturnInput> {
  const issues: { field: string; message: string }[] = [];
  if (!isValidDateString(draft.returnDate)) {
    issues.push({ field: 'returnDate', message: 'required' });
  }
  if (draft.reason.trim() === '') {
    issues.push({ field: 'reason', message: 'reason-required' });
  }

  const builtLines: { purchaseReceiptLineId: string; locationId: string; quantity: string; against: PurchaseReturnAgainst }[] = [];
  for (const line of draft.lines) {
    const qty = line.qty.trim();
    if (qty === '') continue;
    const cap = line.against === 'BILLED' ? line.billedCap : line.unbilledCap;
    if (!isPositiveQty(qty) || !isQtyAtMost(qty, cap)) {
      issues.push({ field: `lines.${line.receiptLineId}`, message: 'invalid-qty' });
      continue;
    }
    builtLines.push({
      purchaseReceiptLineId: line.receiptLineId,
      locationId: line.locationId,
      quantity: qty,
      against: line.against,
    });
  }
  if (builtLines.length === 0 && issues.length === 0) {
    issues.push(formIssue('no-lines'));
  }
  if (issues.length > 0) {
    return { ok: false, issues };
  }

  const parsed = CreatePurchaseReturnSchema.safeParse({
    returnDate: draft.returnDate.trim(),
    reason: draft.reason.trim(),
    notes: draft.notes.trim() || null,
    lines: builtLines,
  });
  if (!parsed.success) {
    const mapped = zodIssuesToFieldIssues(parsed.error.issues).map((issue) => {
      const lineMatch = issue.field.match(/^lines\.(\d+)\./);
      if (lineMatch) {
        const built = builtLines[Number(lineMatch[1])];
        return {
          field: `lines.${built?.purchaseReceiptLineId ?? lineMatch[1]}`,
          message: issue.message,
        };
      }
      return issue;
    });
    return { ok: false, issues: mapped };
  }
  return { ok: true, data: parsed.data };
}
