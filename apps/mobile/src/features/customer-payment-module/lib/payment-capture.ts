/**
 * Record-payment form payloads. Pure functions — no I/O, unit-testable.
 * Mirrors the web record-payment dialog
 * (`apps/web/src/features/customer-payment-module/dialog/payment-dialog.tsx`):
 * create a DRAFT and post it online; offline, capture it as pending.
 */
import {
  CustomerPaymentCapturePatchSchema,
  type CustomerPaymentCapturePatch,
} from '@avuny/contracts/sync';
import {
  CreateCustomerPaymentSchema,
  type CreateCustomerPaymentInput,
  type CustomerPaymentMethod,
} from '@avuny/contracts/customer-payment';
import { toMinorUnits } from '../../../lib/money';
import {
  zodIssuesToFieldIssues,
  type FieldIssue,
} from '../../../lib/validation';

export type { CustomerPaymentMethod };

export interface RecordPaymentFormValues {
  partyId: string;
  salesInvoiceId: string;
  /** Outstanding of the picked invoice, minor units (never sent). */
  outstandingMinor: string;
  currency: string;
  paymentDate: string;
  method: CustomerPaymentMethod;
  /** Decimal in major units as typed. */
  amount: string;
  referenceNumber: string;
  notes: string;
}

export type BuildPaymentResult =
  | { ok: true; data: CreateCustomerPaymentInput }
  | {
      ok: false;
      /**
       * One issue per failing field (`salesInvoiceId`, `amount`,
       * `paymentDate`, …). Values are copy keys the container maps
       * to translated text (`no-invoice`, `amount-invalid`,
       * `invalid-money`) or a raw Zod issue message, shown as-is.
       * The old shape collapsed everything into a single message
       * code, so the amount field never showed its own error.
       */
      issues: FieldIssue[];
    };

/**
 * Turn form values into the online create payload, contract-validated.
 * The amount must be above zero and not more than the invoice's
 * outstanding — the same rule the server enforces on post
 * (`CUSTOMER_PAYMENT_EXCEEDS_OUTSTANDING`).
 */
export function buildRecordPaymentPayload(
  values: RecordPaymentFormValues,
  digits: number,
): BuildPaymentResult {
  if (!values.salesInvoiceId) {
    return {
      ok: false,
      issues: [{ field: 'salesInvoiceId', message: 'no-invoice' }],
    };
  }
  const amountMinor = toMinorUnits(values.amount, digits);
  if (amountMinor === null) {
    return {
      ok: false,
      issues: [{ field: 'amount', message: 'invalid-money' }],
    };
  }
  if (
    BigInt(amountMinor) <= 0n ||
    BigInt(amountMinor) > BigInt(values.outstandingMinor)
  ) {
    return {
      ok: false,
      issues: [{ field: 'amount', message: 'amount-invalid' }],
    };
  }
  const parsed = CreateCustomerPaymentSchema.safeParse({
    partyId: values.partyId,
    paymentDate: values.paymentDate,
    method: values.method,
    referenceNumber: values.referenceNumber.trim() || null,
    notes: values.notes.trim() || null,
    allocations: [{ salesInvoiceId: values.salesInvoiceId, amountMinor }],
  });
  if (!parsed.success) {
    const issues = zodIssuesToFieldIssues(parsed.error.issues).map((issue) => {
      // Allocation paths belong to the form's own fields.
      if (issue.field === 'allocations.0.amountMinor') {
        return { field: 'amount', message: issue.message };
      }
      if (issue.field === 'allocations.0.salesInvoiceId') {
        return { field: 'salesInvoiceId', message: issue.message };
      }
      if (issue.field === 'partyId') {
        return { field: 'partyId', message: 'required' };
      }
      return issue;
    });
    return { ok: false, issues };
  }
  return { ok: true, data: parsed.data };
}

/**
 * The offline capture patch for the same payment: a promise, never
 * Paid. `capturedAt` starts the 72h expiry clock; the server
 * re-checks it at replay and at promotion.
 */
export function buildPaymentCapturePatch(
  values: RecordPaymentFormValues,
  digits: number,
  capturedAt: Date = new Date(),
): { ok: true; data: CustomerPaymentCapturePatch } | { ok: false; message: string } {
  const built = buildRecordPaymentPayload(values, digits);
  if (!built.ok) {
    return {
      ok: false,
      message: built.issues.map((issue) => issue.message).join('; '),
    };
  }
  const parsed = CustomerPaymentCapturePatchSchema.safeParse({
    partyId: built.data.partyId,
    salesInvoiceId: built.data.allocations[0]?.salesInvoiceId,
    paymentDate: built.data.paymentDate,
    method: built.data.method,
    amountMinor: built.data.allocations[0]?.amountMinor,
    referenceNumber: built.data.referenceNumber ?? undefined,
    notes: built.data.notes ?? undefined,
    capturedAt: capturedAt.toISOString(),
  });
  if (!parsed.success) {
    return {
      ok: false,
      message: parsed.error.issues.map((i) => i.message).join('; '),
    };
  }
  return { ok: true, data: parsed.data };
}

/** True when the typed amount is a usable payment (above zero, within outstanding). */
export function isAmountUsable(
  amountMajor: string,
  digits: number,
  outstandingMinor: string,
): boolean {
  const minor = toMinorUnits(amountMajor, digits);
  if (minor === null) return false;
  return BigInt(minor) > 0n && BigInt(minor) <= BigInt(outstandingMinor);
}

export type { CustomerPaymentCapturePatch };
