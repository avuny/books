import type { TFunction } from "i18next"

/**
 * Already-translated validation messages for the self-service
 * leave-request form, built by the container from the `self-service`
 * namespace (`validation.*`, the self-service locale files) and passed
 * into the schema factory. The schema takes only strings: no `t()`, no
 * locale branch, and no code naming any locale.
 *
 * English values are byte-identical to what the form showed before
 * this change (the explicit literals, plus zod's own defaults for the
 * reason length checks); only the Arabic values are new. The reason
 * messages bake in the contract bounds (LEAVE_REASON_* constants in
 * `@avuny/contracts/leave`), so changing a bound means updating these
 * strings in both locale files. Deliberately without an explicit
 * message: the half-day enum default (fixed select options with valid
 * defaults) and `invalid_type` for string fields (react-hook-form only
 * writes strings for text inputs), so those issues cannot surface in
 * the app.
 */
export type SelfServiceFormValidationStrings = {
  endDateBeforeStartDate: string
  halfDaySingleDayOnly: string
  invalidDate: string
  invalidId: string
  reasonRequired: string
  reasonTooLong: string
  singleDayTwoHalfDays: string
}

/** Validation messages from the self-service locale files, already translated. */
export function selfServiceValidationCopy(
  t: TFunction<"self-service">
): SelfServiceFormValidationStrings {
  return {
    endDateBeforeStartDate: t("validation.endDateBeforeStartDate"),
    halfDaySingleDayOnly: t("validation.halfDaySingleDayOnly"),
    invalidDate: t("validation.invalidDate"),
    invalidId: t("validation.invalidId"),
    reasonRequired: t("validation.reasonRequired"),
    reasonTooLong: t("validation.reasonTooLong"),
    singleDayTwoHalfDays: t("validation.singleDayTwoHalfDays"),
  }
}
