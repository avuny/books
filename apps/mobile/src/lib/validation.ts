/**
 * Shared shape for client-side validation failures, and the Zod
 * `safeParse` → per-field mapping the forms use (the pattern item /
 * adjustment / transfer already use with react-hook-form). Pure
 * helpers, no I/O — unit-testable.
 *
 * `field` is a dotted path into the form's values (`partyId`,
 * `lines.0.orderedQty`, `allocations.1.amountMinor`). `message` is
 * either a copy key the container maps to translated text
 * (`required`, `invalid-money`, `invalid-rate`, `rate-conflict`,
 * `no-lines`, `no-invoice`, `amount-invalid`) or a raw Zod issue
 * message, shown as-is — the same as the item form does today.
 */
export interface FieldIssue {
  field: string;
  message: string;
}

export type FieldValidationResult<T> =
  | { ok: true; data: T }
  | { ok: false; issues: FieldIssue[] };

export interface ZodIssueLike {
  /** Zod paths are `PropertyKey[]` (symbols possible); joined with `String()`. */
  path: readonly (string | number | symbol)[];
  message: string;
}

/** Map Zod issues onto dotted form-field paths. */
export function zodIssuesToFieldIssues(
  issues: readonly ZodIssueLike[],
): FieldIssue[] {
  return issues.map((issue) => ({
    field: issue.path.map((segment) => String(segment)).join('.'),
    message: issue.message,
  }));
}

/**
 * A form-level issue (no field owns it — e.g. "no lines", "unbalanced").
 * Containers render these as the form-level alert.
 */
export const FORM_FIELD = 'form';

export function formIssue(message: string): FieldIssue {
  return { field: FORM_FIELD, message };
}

/**
 * Split a validation result into per-field errors (a record the view
 * renders under each field) and a form-level message (or null). Known
 * message codes are mapped through `mapCode`; anything else passes
 * through verbatim (raw Zod messages).
 */
export function splitFieldIssues(
  issues: readonly FieldIssue[],
  mapCode: (code: string) => string | null,
): { fieldErrors: Record<string, string>; formError: string | null } {
  const fieldErrors: Record<string, string> = {};
  let formError: string | null = null;
  for (const issue of issues) {
    const text = mapCode(issue.message) ?? issue.message;
    if (issue.field === FORM_FIELD) {
      formError = text;
    } else {
      fieldErrors[issue.field] = text;
    }
  }
  return { fieldErrors, formError };
}
