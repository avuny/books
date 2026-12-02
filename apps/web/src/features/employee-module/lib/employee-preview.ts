import type { EmployeeDto } from "../types.js"

/** Display name for lists, cards and dialogs: names, falling back to code. */
export function getEmployeeDisplayName(
  employee: Pick<
    EmployeeDto,
    "firstNameEn" | "lastNameEn" | "firstNameAr" | "lastNameAr" | "code"
  >,
): string {
  const latin = `${employee.firstNameEn ?? ""} ${employee.lastNameEn ?? ""}`.trim()
  if (latin) return latin
  const arabic = `${employee.firstNameAr ?? ""} ${employee.lastNameAr ?? ""}`.trim()
  if (arabic) return arabic
  return employee.code
}

/** What a sensitive field renders as: its value, or a lock label. */
export interface SensitiveFieldDisplay {
  display: string
  masked: boolean
}

/** A value the server sent already masked (bullet/asterisk runs). */
export function isMaskedSentinel(value: string | null | undefined): boolean {
  if (typeof value !== "string") return false
  const trimmed = value.trim()
  return trimmed.length > 0 && /^[•*·\-_]+$/.test(trimmed)
}

export function describeSensitiveField(args: {
  /** Raw DTO value; null when unset or when the server masked it (D-EMP-3). */
  value: string | null | undefined
  canReadSensitive: boolean
  /** Lock label shown when the caller may not read the field. */
  maskedLabel: string
  /** Shown when the caller may read the field but it is unset. */
  emptyLabel: string
}): SensitiveFieldDisplay {
  const { value, canReadSensitive, maskedLabel, emptyLabel } = args
  if (!canReadSensitive) {
    // Without `read_sensitive:employee` the client cannot tell "masked"
    // from "unset", and must never show the value: the lock label is the
    // safe display either way (SPEC §7, security R3).
    return { display: maskedLabel, masked: true }
  }
  if (value == null || value === "") {
    return { display: emptyLabel, masked: false }
  }
  if (isMaskedSentinel(value)) {
    return { display: maskedLabel, masked: true }
  }
  return { display: value, masked: false }
}
