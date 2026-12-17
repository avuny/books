import { parseApiError } from "@workspace/ui/lib/api-error"

const CODE_SHAPE = /^[A-Z][A-Z0-9_]+$/

/**
 * The message a cashier reads when a charge fails (#1646).
 *
 * The create/advance routes answer a step failure with the wrapper code
 * (`POS_SALE_STEP_FAILED` / `POS_SALE_COMPENSATED`) in `code` and the failing
 * step's own code (e.g. `SALES_ORDER_INSUFFICIENT_STOCK`) in `message`, and an
 * invalid sale with its code in both fields. Rendering `message` raw therefore
 * prints the enum to the cashier. Resolve the most specific code we have copy
 * for — the step code first, then the wrapper — and fall back to the generic
 * localized line; a raw code never reaches the screen.
 */
export function posSaleErrorMessage(
  error: unknown,
  lookup: (code: string) => string | undefined,
  fallback: string
): string {
  const parsed = parseApiError(error)
  const candidates = [
    parsed.message && CODE_SHAPE.test(parsed.message) ? parsed.message : undefined,
    parsed.code,
  ]
  for (const code of candidates) {
    if (!code) continue
    const text = lookup(code)
    if (text) return text
  }
  return fallback
}
