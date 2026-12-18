/**
 * Sales-order form payload. Ported from
 * `apps/web/src/features/sales-order-module/build-payload.ts` — same
 * conversion rules, same contract validation. Pure functions, no I/O.
 */
import {
  CreateSalesOrderSchema,
  type CreateSalesOrderInput,
} from '@avuny/contracts/sales-order';
import { percentToBps, toMinorUnits } from '../../../lib/money';
import {
  formIssue,
  zodIssuesToFieldIssues,
  type FieldIssue,
} from '../../../lib/validation';

export type SalesOrderFormLine = {
  itemId: string;
  /** Display name of the picked item (never sent). */
  itemName: string;
  locationId: string;
  /** Display name of the picked location (never sent). */
  locationName: string;
  unitId: string;
  /** Display symbol of the line unit (never sent). */
  unitSymbol: string;
  orderedQty: string;
  /** Decimal in major units as typed, e.g. "125.50". */
  unitPrice: string;
  discountAmount: string;
  /** Which discount input the user picked. Only that one is sent. Defaults to percent. */
  discountMode?: 'percent' | 'amount';
  /** Percent as typed, e.g. "10". Use this or discountAmount, not both. */
  discountRate: string;
  /** Percent as typed, e.g. "14". */
  taxRate: string;
  requestedDeliveryDate: string;
  notes: string;
};

export type SalesOrderFormValues = {
  partyId: string;
  orderDate: string;
  requestedDeliveryDate: string;
  paymentTermId: string;
  warehouseId: string;
  customerReference: string;
  notes: string;
  lines: SalesOrderFormLine[];
};

export type BuildResult =
  | { ok: true; data: CreateSalesOrderInput }
  | {
      ok: false;
      /**
       * One issue per failing field, keyed by the form field the view
       * renders (`partyId`, `orderDate`, `lines.2.unitPrice`). `form`
       * is a failure no field owns (e.g. no lines at all). Values are
       * copy keys the container maps to translated text
       * (`no-lines`, `invalid-money`, `invalid-rate`,
       * `rate-conflict`, `required`) or a raw Zod issue message,
       * shown as-is. The old shape collapsed everything into a
       * single message code, so no field was ever highlighted.
       */
      issues: FieldIssue[];
    };

export const emptySalesOrderLine = (): SalesOrderFormLine => ({
  itemId: '',
  itemName: '',
  locationId: '',
  locationName: '',
  unitId: '',
  unitSymbol: '',
  orderedQty: '1',
  unitPrice: '',
  discountAmount: '',
  discountMode: 'percent',
  discountRate: '',
  taxRate: '',
  requestedDeliveryDate: '',
  notes: '',
});

/**
 * Turn form values into the API payload: drop blank lines, convert
 * money, validate with the contract schema. Lines are always in the
 * item's base unit on the phone — the web form's multi-unit picker
 * is deferred (see TODO.md).
 */
export function buildSalesOrderPayload(
  values: SalesOrderFormValues,
  digits: number,
): BuildResult {
  // Lines without an item are blanks the user has not filled yet;
  // they are dropped, but the surviving lines keep their original
  // form index so a validation issue lands on the right line card.
  const kept = values.lines
    .map((line, index) => ({ line, index }))
    .filter(({ line }) => line.itemId);
  if (kept.length === 0) {
    return { ok: false, issues: [formIssue('no-lines')] };
  }
  const converted = [];
  const convertedIndexToFormIndex: number[] = [];
  for (const { line: l, index: formIndex } of kept) {
    const unitPrice = toMinorUnits(l.unitPrice || '0', digits);
    const discountAmount = toMinorUnits(l.discountAmount || '0', digits);
    if (unitPrice === null) {
      return {
        ok: false,
        issues: [{ field: `lines.${formIndex}.unitPrice`, message: 'invalid-money' }],
      };
    }
    if (discountAmount === null) {
      return {
        ok: false,
        issues: [{ field: `lines.${formIndex}.discountAmount`, message: 'invalid-money' }],
      };
    }
    const discountRateBps = percentToBps(l.discountRate);
    if (discountRateBps === null) {
      return {
        ok: false,
        issues: [{ field: `lines.${formIndex}.discountRate`, message: 'invalid-rate' }],
      };
    }
    const taxRateBps = percentToBps(l.taxRate);
    if (taxRateBps === null) {
      return {
        ok: false,
        issues: [{ field: `lines.${formIndex}.taxRate`, message: 'invalid-rate' }],
      };
    }
    if (discountRateBps > 0 && BigInt(discountAmount) > 0n) {
      return {
        ok: false,
        issues: [{ field: `lines.${formIndex}.discountRate`, message: 'rate-conflict' }],
      };
    }
    convertedIndexToFormIndex.push(formIndex);
    converted.push({
      itemId: l.itemId,
      locationId: l.locationId,
      unitId: l.unitId,
      orderedQty: l.orderedQty.trim(),
      unitPrice,
      discountAmount,
      discountRateBps,
      taxRateBps,
      requestedDeliveryDate: l.requestedDeliveryDate || null,
      notes: l.notes.trim() || null,
    });
  }

  const parsed = CreateSalesOrderSchema.safeParse({
    partyId: values.partyId,
    orderDate: values.orderDate,
    requestedDeliveryDate: values.requestedDeliveryDate || null,
    paymentTermId: values.paymentTermId || null,
    warehouseId: values.warehouseId || null,
    customerReference: values.customerReference.trim() || null,
    notes: values.notes.trim() || null,
    lines: converted,
  });
  if (!parsed.success) {
    const issues = zodIssuesToFieldIssues(parsed.error.issues).map((issue) => {
      // Re-key converted line indices back to form line indices.
      const lineMatch = issue.field.match(/^lines\.(\d+)\.(.+)$/);
      if (lineMatch) {
        const formIndex = convertedIndexToFormIndex[Number(lineMatch[1])];
        return {
          field: `lines.${formIndex}.${lineMatch[2]}`,
          message: issue.message,
        };
      }
      // A missing customer is a required-field failure, not a UUID lecture.
      if (issue.field === 'partyId') {
        return { field: 'partyId', message: 'required' };
      }
      return issue;
    });
    return { ok: false, issues };
  }
  return { ok: true, data: parsed.data };
}
