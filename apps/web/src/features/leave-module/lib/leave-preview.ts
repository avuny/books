import type { LeaveTypeDto } from "../types.js"

/**
 * Display name for a leave type in the caller's language. Falls back to
 * the other language, then the code — a type is never shown blank.
 */
export function getLeaveTypeDisplayName(
  type: Pick<LeaveTypeDto, "nameEn" | "nameAr" | "code">,
  language: string,
): string {
  const primary =
    language.startsWith("ar") ? type.nameAr : type.nameEn
  if (primary.trim()) return primary
  const fallback =
    language.startsWith("ar") ? type.nameEn : type.nameAr
  if (fallback.trim()) return fallback
  return type.code
}

/** Short label for one request in lists and dialogs: type + dates. */
export function describeLeaveRequest(request: {
  startDate: string
  endDate: string
}): string {
  return request.startDate === request.endDate
    ? request.startDate
    : `${request.startDate} – ${request.endDate}`
}
