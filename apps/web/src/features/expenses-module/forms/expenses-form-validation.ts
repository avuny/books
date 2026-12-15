import type { TFunction } from "i18next"

/**
 * Already-translated validation messages for the expenses forms, built by
 * the containers from the `expenses` namespace (`copy.validation.*`) and
 * passed into the schema factories. The schemas take only strings: no
 * `t()`, no locale branch, and no code naming any locale.
 *
 * English values are byte-identical to what the forms showed before this
 * change (explicit literals, plus zod's own default for the claim-lines
 * cap); only the Arabic values are new. The length/range messages bake
 * in the contract bounds (EXPENSE_* constants in `@avuny/contracts`), so
 * changing a bound means updating these strings in both locale files.
 * Deliberately without an explicit message: the decision / requires-
 * receipt / status / payout-method enum defaults (fixed options with
 * valid defaults) and `invalid_type` for string fields (react-hook-form
 * only writes strings for text inputs), so those issues cannot surface
 * in the app.
 */
export type ExpensesFormValidationStrings = {
  employeeRequired: string
  currencyCode: string
  amountNumber: string
  amountPositive: string
  purposeLength: string
  codeLength: string
  nameLength: string
  descriptionTooLong: string
  mappingKeyTooLong: string
  thresholdPositive: string
  categoryRequired: string
  dateRequired: string
  descriptionLength: string
  lineRequired: string
  linesTooMany: string
  noteTooLong: string
  principalNumber: string
  principalPositive: string
  installmentsWhole: string
  installmentsRange: string
  firstDueDateRequired: string
  paymentAccountId: string
}

/** Validation messages from the expenses locale files, already translated. */
export function expensesValidationCopy(
  t: TFunction<"expenses">
): ExpensesFormValidationStrings {
  return {
    employeeRequired: t("validation.employeeRequired"),
    currencyCode: t("validation.currencyCode"),
    amountNumber: t("validation.amountNumber"),
    amountPositive: t("validation.amountPositive"),
    purposeLength: t("validation.purposeLength"),
    codeLength: t("validation.codeLength"),
    nameLength: t("validation.nameLength"),
    descriptionTooLong: t("validation.descriptionTooLong"),
    mappingKeyTooLong: t("validation.mappingKeyTooLong"),
    thresholdPositive: t("validation.thresholdPositive"),
    categoryRequired: t("validation.categoryRequired"),
    dateRequired: t("validation.dateRequired"),
    descriptionLength: t("validation.descriptionLength"),
    lineRequired: t("validation.lineRequired"),
    linesTooMany: t("validation.linesTooMany"),
    noteTooLong: t("validation.noteTooLong"),
    principalNumber: t("validation.principalNumber"),
    principalPositive: t("validation.principalPositive"),
    installmentsWhole: t("validation.installmentsWhole"),
    installmentsRange: t("validation.installmentsRange"),
    firstDueDateRequired: t("validation.firstDueDateRequired"),
    paymentAccountId: t("validation.paymentAccountId"),
  }
}
