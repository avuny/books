import { parseApiError } from "@workspace/ui/lib/api-error"

const CODE_SHAPE = /^[A-Z][A-Z0-9_]+$/

/**
 * The create/advance routes answer a compensated step with the wrapper code (`POS_SALE_COMPENSATED`) in
 * `code` and the refusing service's own code and message in `message`, joined as `<code>: <message>`
 * (#1855). The wrapper code alone says nothing the cashier can act on, so the prefix is read here.
 */
const STEP_PREFIX = /^([A-Z][A-Z0-9_]+):\s*([\s\S]*)$/

/** The permission a refusal names as missing, e.g. `(missing confirm:sales-order)`. */
const MISSING_PERMISSION = /\(missing ([^)]+)\)/

export type PosSaleFailure = {
  /** The most specific code the refusal carries: the step's own code when the message names one. */
  code?: string
  /** The refusing service's message, when the refusal carries one. */
  detail?: string
}

/**
 * The step code and detail a refused charge carries (#1888). The wrapper code is the fallback: it is the
 * only code an invalid sale carries, and the only one left when the message is prose rather than a code.
 */
export function posSaleFailure(error: unknown): PosSaleFailure {
  const parsed = parseApiError(error)
  const message = parsed.message?.trim()
  if (message && CODE_SHAPE.test(message)) return { code: message }
  if (message) {
    const prefixed = STEP_PREFIX.exec(message)
    if (prefixed?.[1])
      return { code: prefixed[1], detail: prefixed[2]?.trim() || undefined }
  }
  return { code: parsed.code }
}

/**
 * The message a cashier reads when a charge fails (#1646).
 *
 * The routes put the failing step's own code (e.g. `SALES_ORDER_INSUFFICIENT_STOCK`) in `message`, and a
 * compensated step puts it in front of the service's message (#1855). Rendering `message` raw therefore
 * prints the enum to the cashier. Resolve the most specific code we have copy for — the step code first,
 * then the wrapper — and fall back to the generic localized line; a raw code never reaches the screen.
 */
export function posSaleErrorMessage(
  error: unknown,
  lookup: (code: string) => string | undefined,
  fallback: string
): string {
  const parsed = parseApiError(error)
  const candidates = [posSaleFailure(error).code, parsed.code]
  for (const code of candidates) {
    if (!code) continue
    const text = lookup(code)
    if (text) return text
  }
  return fallback
}

/**
 * The permission a refused step says the cashier's role is missing (#1888). A compensated sale is the one
 * failure an admin can fix in a minute, but only if the screen says which permission to grant: the API
 * names it in the step's message, and the register used to drop it on the floor.
 */
export function posSaleMissingPermission(error: unknown): string | undefined {
  const { code, detail } = posSaleFailure(error)
  if (code !== "ROLE_PERMISSION_DENIED" || !detail) return undefined
  const named = MISSING_PERMISSION.exec(detail)
  return named?.[1]?.trim() || undefined
}
