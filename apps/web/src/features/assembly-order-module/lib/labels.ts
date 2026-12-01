import type { TFunction } from "i18next"

/** Status badge text for an assembly order (SPEC section 7). */
export function statusLabel(t: TFunction<"assembly-order">, status: string): string {
  switch (status) {
    case "DRAFT":
      return t("page.draft")
    case "POSTED":
      return t("page.posted")
    case "REVERSED":
      return t("page.reversed")
    case "CANCELLED":
      return t("page.cancelled")
    default:
      return status
  }
}

/** Money as the user reads it: minor units through the organization currency. */
export function formatMinor(minor: string | null, currency: string): string {
  if (minor === null) return "—"
  const digits = (() => {
    try {
      return new Intl.NumberFormat("en", { style: "currency", currency }).resolvedOptions().maximumFractionDigits ?? 2
    } catch {
      return 2
    }
  })()
  const padded = minor.padStart(digits + 1, "0")
  const major = digits > 0 ? `${padded.slice(0, -digits)}.${padded.slice(-digits)}` : padded
  try {
    return new Intl.NumberFormat(undefined, { style: "currency", currency }).format(Number(major))
  } catch {
    return `${major} ${currency}`
  }
}
