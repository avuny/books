/**
 * Purchase-order form payload. Pure functions — no I/O, unit-testable.
 * Assembles the form state into a `CreatePurchaseOrderInput` and
 * validates it with the contracts schema (the same schema the server
 * validates with). Failures come back per field so the form can
 * highlight the field instead of showing one form-level string.
 */
import {
  CreatePurchaseOrderSchema,
  type CreatePurchaseOrderInput,
  type PurchaseOrderLineInput,
} from '@avuny/contracts/purchase-order';
import { isValidDateString, majorToMinor } from './format-money';
import {
  formIssue,
  zodIssuesToFieldIssues,
  type FieldIssue,
  type FieldValidationResult,
} from '../../../lib/validation';

/** One added line, as the form holds it (major-unit price as typed). */
export interface PurchaseOrderLineDraft {
  itemId: string;
  locationId: string;
  unitId: string;
  orderedQty: string;
  unitPriceMajor: string;
  taxRateBps: number;
}

export interface PurchaseOrderDraft {
  vendorId: string | null;
  orderDate: string;
  expectedDeliveryDate: string;
  paymentTermId: string | null;
  warehouseId: string | null;
  supplierReference: string;
  notes: string;
  lines: PurchaseOrderLineDraft[];
}

export function buildPurchaseOrderInput(
  draft: PurchaseOrderDraft,
  currency: string,
): FieldValidationResult<CreatePurchaseOrderInput> {
  const issues: FieldIssue[] = [];
  if (!draft.vendorId) {
    issues.push({ field: 'vendorId', message: 'required' });
  }
  if (!draft.warehouseId) {
    issues.push({ field: 'warehouseId', message: 'required' });
  }
  if (!isValidDateString(draft.orderDate)) {
    issues.push({ field: 'orderDate', message: 'required' });
  }
  if (
    draft.expectedDeliveryDate.trim() !== '' &&
    !isValidDateString(draft.expectedDeliveryDate.trim())
  ) {
    issues.push({ field: 'expectedDeliveryDate', message: 'required' });
  }
  if (draft.lines.length === 0) {
    issues.push(formIssue('no-lines'));
  }
  if (issues.length > 0) {
    return { ok: false, issues };
  }

  const orderLines: PurchaseOrderLineInput[] = [];
  for (const [index, line] of draft.lines.entries()) {
    const unitPrice = majorToMinor(line.unitPriceMajor, currency);
    if (unitPrice === null) {
      return {
        ok: false,
        issues: [{ field: `lines.${index}.unitPrice`, message: 'invalid-money' }],
      };
    }
    orderLines.push({
      itemId: line.itemId,
      description: null,
      warehouseId: draft.warehouseId,
      locationId: line.locationId,
      unitId: line.unitId,
      orderedQty: line.orderedQty,
      unitPrice,
      discountAmount: '0',
      discountRateBps: 0,
      taxRateBps: line.taxRateBps,
      expectedDeliveryDate: null,
      notes: null,
    });
  }

  const parsed = CreatePurchaseOrderSchema.safeParse({
    partyId: draft.vendorId,
    orderDate: draft.orderDate.trim(),
    expectedDeliveryDate: draft.expectedDeliveryDate.trim() || null,
    paymentTermId: draft.paymentTermId || null,
    warehouseId: draft.warehouseId,
    supplierReference: draft.supplierReference.trim() || null,
    notes: draft.notes.trim() || null,
    lines: orderLines,
  });
  if (!parsed.success) {
    const issues = zodIssuesToFieldIssues(parsed.error.issues).map((issue) => {
      // The schema field is the vendor id; the form field is the vendor picker.
      if (issue.field === 'partyId') {
        return { field: 'vendorId', message: issue.message };
      }
      return issue;
    });
    return { ok: false, issues };
  }
  return { ok: true, data: parsed.data };
}
