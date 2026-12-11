import {
  CERTIFICATION_REMINDER_LEAD_DAYS_MAX,
  CERTIFICATION_REMINDER_LEAD_DAYS_MIN,
  ENROLLMENT_ACTIVE_STATUSES,
  ENROLLMENT_SEAT_CONSUMING_STATUSES,
  TRAINING_REMINDER_DEFAULT_LEAD_DAYS,
  TRAINING_SESSION_BLOCKING_STATUSES,
  type CertificationValidity,
  type EnrollmentStatus,
  type TrainingSessionStatus,
} from "@avuny/contracts/training"

/**
 * Pure, unit-testable transition/derivation rules; no I/O. Status
 * params are `string` because DB rows type status as varchar; an
 * unknown status simply matches no transition.
 * (performance.rules.ts pattern.)
 *
 * Dates here are ISO calendar dates ("YYYY-MM-DD") in the
 * organization time zone (D-TRN-6, D-TRN-10): the service resolves
 * "today" through `dateInTimeZone` and every comparison below is a
 * plain string comparison, which is chronological for ISO dates.
 */

/* ---------- courses (D-TRN-2) ---------- */

/** Archive is reversible: ACTIVE <-> ARCHIVED through PATCH. */
export function canMoveCourseStatus(from: string, to: string): boolean {
  return (
    from === to ||
    (from === "ACTIVE" && to === "ARCHIVED") ||
    (from === "ARCHIVED" && to === "ACTIVE")
  )
}

export function isCourseArchived(status: string): boolean {
  return status === "ARCHIVED"
}

/* ---------- sessions (D-TRN-3) ---------- */

/**
 * Status moves through PATCH: DRAFT -> SCHEDULED -> COMPLETED /
 * CANCELLED. A DRAFT session may also be cancelled outright.
 * COMPLETED and CANCELLED are terminal. A PATCH that repeats the
 * current status is a no-op move and is allowed.
 */
const SESSION_TRANSITIONS: Record<
  TrainingSessionStatus,
  readonly TrainingSessionStatus[]
> = {
  DRAFT: ["SCHEDULED", "CANCELLED"],
  SCHEDULED: ["COMPLETED", "CANCELLED"],
  COMPLETED: [],
  CANCELLED: [],
}

export function canMoveSessionStatus(from: string, to: string): boolean {
  return (
    from === to ||
    (SESSION_TRANSITIONS[from as TrainingSessionStatus] ?? []).includes(
      to as TrainingSessionStatus
    )
  )
}

/** Terminal sessions are read-only history (D-TRN-3). */
export function isSessionTerminal(status: string): boolean {
  return status === "COMPLETED" || status === "CANCELLED"
}

/** New enrollments land only on a live session (D-TRN-4). */
export function sessionAcceptsEnrollments(status: string): boolean {
  return status === "DRAFT" || status === "SCHEDULED"
}

/** Delete is DRAFT only, and only with no enrollments (D-TRN-3). */
export function canDeleteSession(status: string): boolean {
  return status === "DRAFT"
}

/**
 * Capacity cannot shrink below the seat-consuming enrollments
 * already holding seats (D-TRN-3).
 */
export function capacityCoversSeats(
  capacity: number,
  seatConsumingCount: number
): boolean {
  return capacity >= seatConsumingCount
}

/** A future DRAFT/SCHEDULED session blocks disabling (D-TRN-12). */
export function isSessionBlockingDisable(
  status: string,
  startsAt: Date,
  now: Date
): boolean {
  return (
    (TRAINING_SESSION_BLOCKING_STATUSES as readonly string[]).includes(
      status
    ) && startsAt.getTime() > now.getTime()
  )
}

/* ---------- enrollments (D-TRN-4, D-TRN-5) ---------- */

/**
 * Status moves through PATCH: ENROLLED -> ATTENDED / ABSENT /
 * CANCELLED. Attendance corrections move ATTENDED <-> ABSENT (the
 * service clears `result` when leaving ATTENDED). CANCELLED is
 * terminal: re-enrolling after a cancellation is a new row, which
 * the duplicate guard allows because CANCELLED is not active.
 */
const ENROLLMENT_TRANSITIONS: Record<
  EnrollmentStatus,
  readonly EnrollmentStatus[]
> = {
  ENROLLED: ["ATTENDED", "ABSENT", "CANCELLED"],
  ATTENDED: ["ABSENT", "CANCELLED"],
  ABSENT: ["ATTENDED", "CANCELLED"],
  CANCELLED: [],
}

export function canMoveEnrollmentStatus(from: string, to: string): boolean {
  return (
    from === to ||
    (ENROLLMENT_TRANSITIONS[from as EnrollmentStatus] ?? []).includes(
      to as EnrollmentStatus
    )
  )
}

/** Seat-consuming = ENROLLED + ATTENDED (D-TRN-4, AC1). */
export function isSeatConsuming(status: string): boolean {
  return (ENROLLMENT_SEAT_CONSUMING_STATUSES as readonly string[]).includes(
    status
  )
}

/** Active (duplicate-guard) = non-CANCELLED (D-TRN-4). */
export function isActiveEnrollment(status: string): boolean {
  return (ENROLLMENT_ACTIVE_STATUSES as readonly string[]).includes(status)
}

/** A seat is free while seat-consuming enrollments are below capacity. */
export function sessionHasFreeSeat(
  capacity: number,
  seatConsumingCount: number
): boolean {
  return seatConsumingCount < capacity
}

/** Only an ACTIVE employee can be newly enrolled (D-TRN-4). */
export function employeeCanEnroll(status: string): boolean {
  return status === "ACTIVE"
}

/**
 * Delete is ENROLLED / CANCELLED only: ATTENDED / ABSENT rows are
 * attendance history and are kept (cancel instead). Recorded as a
 * proposal in the R2 log; the design package does not name it.
 */
export function canDeleteEnrollment(status: string): boolean {
  return status === "ENROLLED" || status === "CANCELLED"
}

/* ---------- calendar dates in the organization time zone ---------- */

/**
 * The calendar date ("YYYY-MM-DD") of an instant in an IANA time
 * zone, via Intl parts (no date library). An unknown zone falls back
 * to UTC rather than failing the read: `organizations.timezone` is a
 * foreign key to the geo timezones table, so this is belt-and-braces.
 */
export function dateInTimeZone(now: Date, timeZone: string): string {
  try {
    const parts = new Intl.DateTimeFormat("en-CA", {
      timeZone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).formatToParts(now)
    const get = (type: string) =>
      parts.find((p) => p.type === type)?.value ?? ""
    return `${get("year")}-${get("month")}-${get("day")}`
  } catch {
    return now.toISOString().slice(0, 10)
  }
}

/** Add whole days to an ISO date; UTC arithmetic, DST-free. */
export function addDaysToDate(isoDate: string, days: number): string {
  const d = new Date(`${isoDate}T00:00:00Z`)
  d.setUTCDate(d.getUTCDate() + days)
  return d.toISOString().slice(0, 10)
}

/**
 * Add whole months to an ISO date, clamping the day to the target
 * month's last day (2026-01-31 + 1 month = 2026-02-28). This is the
 * expires_on default derivation (D-TRN-6): issued_on + the course's
 * validity_months, computed once at creation and then stored.
 */
export function addMonthsToDate(isoDate: string, months: number): string {
  const [year, month, day] = isoDate.split("-").map(Number) as [
    number,
    number,
    number,
  ]
  const targetMonthIndex = month - 1 + months
  const targetYear = year + Math.floor(targetMonthIndex / 12)
  const targetMonth = ((targetMonthIndex % 12) + 12) % 12
  const lastDay = new Date(Date.UTC(targetYear, targetMonth + 1, 0)).getUTCDate()
  const clampedDay = Math.min(day, lastDay)
  const mm = String(targetMonth + 1).padStart(2, "0")
  const dd = String(clampedDay).padStart(2, "0")
  return `${targetYear}-${mm}-${dd}`
}

/* ---------- certifications (D-TRN-6, D-TRN-10) ---------- */

/**
 * Derived validity, never stored. `today` is the organization-zone
 * calendar date; `largestLeadDays` is the largest reminder lead
 * time, so EXPIRING is exactly the window the reminder job and the
 * expiring list share. Boundary inclusive (D-TRN-10): a certificate
 * expiring today is EXPIRING (or VALID with a zero lead), not
 * EXPIRED, until tomorrow in the organization zone.
 */
export function deriveCertificationValidity(input: {
  revokedAt: Date | null
  expiresOn: string | null
  today: string
  largestLeadDays: number
}): CertificationValidity {
  if (input.revokedAt !== null) return "REVOKED"
  if (input.expiresOn === null) return "NO_EXPIRY"
  if (input.expiresOn < input.today) return "EXPIRED"
  if (input.expiresOn <= addDaysToDate(input.today, input.largestLeadDays)) {
    return "EXPIRING"
  }
  return "VALID"
}

/**
 * The stored expires_on default (D-TRN-6): an explicit value wins;
 * otherwise issued_on + course validity_months when course-linked;
 * otherwise null (no expiry). Later course edits never rewrite it.
 */
export function defaultExpiresOn(input: {
  issuedOn: string
  expiresOn: string | null | undefined
  courseValidityMonths: number | null | undefined
}): string | null {
  if (input.expiresOn !== undefined) return input.expiresOn
  if (input.courseValidityMonths != null) {
    return addMonthsToDate(input.issuedOn, input.courseValidityMonths)
  }
  return null
}

/* ---------- reminders (D-TRN-11, AC3) ---------- */

/**
 * Lead times from the settings port; null (unset, the only state
 * until a settings surface exists) falls back to the org-editable
 * default [30, 7] days — never a statutory figure. Values are
 * de-duplicated, clamped to the DB check range, and sorted
 * descending so index 0 is the largest (the EXPIRING window).
 */
export function normalizeLeadDays(
  configured: readonly number[] | null | undefined
): number[] {
  const source =
    configured && configured.length > 0
      ? configured
      : [...TRAINING_REMINDER_DEFAULT_LEAD_DAYS]
  const cleaned = [
    ...new Set(
      source
        .filter((d) => Number.isFinite(d))
        .map((d) =>
          Math.min(
            CERTIFICATION_REMINDER_LEAD_DAYS_MAX,
            Math.max(CERTIFICATION_REMINDER_LEAD_DAYS_MIN, Math.trunc(d))
          )
        )
    ),
  ]
  return cleaned.sort((a, b) => b - a)
}

/**
 * A reminder is due when today (organization zone) has reached
 * expires_on - lead_days, and the certificate has not already
 * expired: a missed window does not create a late reminder for an
 * expired certificate (the expiring list flags it EXPIRED instead).
 */
export function reminderIsDue(input: {
  today: string
  expiresOn: string
  leadDays: number
}): boolean {
  if (input.expiresOn < input.today) return false
  return input.today >= addDaysToDate(input.expiresOn, -input.leadDays)
}

export const trainingRules = {
  canMoveCourseStatus,
  isCourseArchived,
  canMoveSessionStatus,
  isSessionTerminal,
  sessionAcceptsEnrollments,
  canDeleteSession,
  capacityCoversSeats,
  isSessionBlockingDisable,
  canMoveEnrollmentStatus,
  isSeatConsuming,
  isActiveEnrollment,
  sessionHasFreeSeat,
  employeeCanEnroll,
  canDeleteEnrollment,
  dateInTimeZone,
  addDaysToDate,
  addMonthsToDate,
  deriveCertificationValidity,
  defaultExpiresOn,
  normalizeLeadDays,
  reminderIsDue,
}
