/**
 * Display names for lists, cards and dialogs: bilingual names first,
 * falling back to code. The web never recomputes server values (late /
 * worked / overtime minutes come from the record, stored at close).
 */
export function getShiftDisplayName(item: {
  nameEn?: string | null
  nameAr?: string | null
  code: string
}): string {
  const latin = (item.nameEn ?? "").trim()
  if (latin) return latin
  const arabic = (item.nameAr ?? "").trim()
  if (arabic) return arabic
  return item.code
}

/** Holiday display name: bilingual names, falling back to the date. */
export function getHolidayDisplayName(item: {
  nameEn?: string | null
  nameAr?: string | null
  date: string
}): string {
  const latin = (item.nameEn ?? "").trim()
  if (latin) return latin
  const arabic = (item.nameAr ?? "").trim()
  if (arabic) return arabic
  return item.date
}

/** Holiday calendar display name: bilingual names, falling back to code. */
export function getHolidayCalendarDisplayName(item: {
  nameEn?: string | null
  nameAr?: string | null
  code: string
}): string {
  return getShiftDisplayName(item)
}

/** Attendance record display name: employee id + work date. */
export function getRecordDisplayName(item: {
  employeeId: string
  workDate: string
}): string {
  return `${item.employeeId} · ${item.workDate}`
}

/** Correction display name: the reason, falling back to the record id. */
export function getCorrectionDisplayName(item: {
  reason?: string | null
  recordId: string
}): string {
  const reason = (item.reason ?? "").trim()
  return reason || item.recordId
}

/** Overtime rule display name: day type + multiplier. */
export function getOvertimeRuleDisplayName(item: {
  dayType: string
  multiplier: number
}): string {
  return `${item.dayType} × ${item.multiplier}`
}
