import type { TFunction } from "i18next"

/**
 * Already-translated validation messages for the leave forms (request,
 * leave type, balance adjustment, reject), built by the containers from
 * the `leave` namespace (`copy.validation.*`, the leave locale files)
 * and passed into the schema factories. The schemas take only strings:
 * no `t()`, no locale branch, and no code naming any locale.
 *
 * English values are byte-identical to what the forms showed before
 * this change (the explicit literals, plus zod's own defaults for the
 * length checks); only the Arabic values are new. The length messages
 * bake in the contract bounds (LEAVE_* constants in
 * `@avuny/contracts/leave`), so changing a bound means updating these
 * strings in both locale files. Deliberately without an explicit
 * message: the half-day / paid / requires-attachment / carry-over enum
 * defaults (fixed select options with valid defaults) and
 * `invalid_type` for string fields (react-hook-form only writes
 * strings for text inputs), so those issues cannot surface in the app.
 */
export type LeaveFormValidationStrings = {
  adjustmentDaysInvalid: string
  adjustmentZero: string
  codeFormat: string
  codeRequired: string
  codeTooLong: string
  endDateBeforeStartDate: string
  halfDaySingleDayOnly: string
  invalidDate: string
  invalidId: string
  maxConsecutiveDaysWholeNumber: string
  nameRequired: string
  nameTooLong: string
  reasonRequired: string
  reasonTooLong: string
  rejectReasonRequired: string
  singleDayTwoHalfDays: string
}

/** Validation messages from the leave locale files, already translated. */
export function leaveValidationCopy(
  t: TFunction<"leave">
): LeaveFormValidationStrings {
  return {
    adjustmentDaysInvalid: t("validation.adjustmentDaysInvalid"),
    adjustmentZero: t("validation.adjustmentZero"),
    codeFormat: t("validation.codeFormat"),
    codeRequired: t("validation.codeRequired"),
    codeTooLong: t("validation.codeTooLong"),
    endDateBeforeStartDate: t("validation.endDateBeforeStartDate"),
    halfDaySingleDayOnly: t("validation.halfDaySingleDayOnly"),
    invalidDate: t("validation.invalidDate"),
    invalidId: t("validation.invalidId"),
    maxConsecutiveDaysWholeNumber: t(
      "validation.maxConsecutiveDaysWholeNumber"
    ),
    nameRequired: t("validation.nameRequired"),
    nameTooLong: t("validation.nameTooLong"),
    reasonRequired: t("validation.reasonRequired"),
    reasonTooLong: t("validation.reasonTooLong"),
    rejectReasonRequired: t("validation.rejectReasonRequired"),
    singleDayTwoHalfDays: t("validation.singleDayTwoHalfDays"),
  }
}
