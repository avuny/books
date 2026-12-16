import type { TFunction } from "i18next"

/**
 * Already-translated validation messages for the opportunity forms
 * (create/update deal, lose, advance), built by the containers from the
 * `opportunity` namespace (`copy.validation.*`, the opportunity locale
 * files) and passed into the schema factories. The schemas take only
 * strings: no `t()`, no locale branch, and no code naming any locale.
 *
 * English values are byte-identical to what the forms showed before
 * this change (the explicit literals, plus zod's own defaults for the
 * uuid / length / enum / refine checks); only the Arabic values are
 * new. The length messages bake in the contract bounds
 * (OPPORTUNITY_* constants in `@avuny/contracts/opportunity`), so
 * changing a bound means updating these strings in both locale files.
 * Win and reopen are confirm-only dialogs with no form fields, so they
 * surface no validation messages.
 */
export type OpportunityFormValidationStrings = {
  amountInvalid: string
  currencyCodeFormat: string
  currencyCodeTooLong: string
  currencyCodeTooShort: string
  expectedCloseDateFormat: string
  invalidDate: string
  invalidId: string
  lostReasonRequired: string
  lostReasonTooLong: string
  stageInvalid: string
  titleRequired: string
  titleTooLong: string
}

/** Validation messages from the opportunity locale files, already translated. */
export function opportunityValidationCopy(
  t: TFunction<"opportunity">
): OpportunityFormValidationStrings {
  return {
    amountInvalid: t("validation.amountInvalid"),
    currencyCodeFormat: t("validation.currencyCodeFormat"),
    currencyCodeTooLong: t("validation.currencyCodeTooLong"),
    currencyCodeTooShort: t("validation.currencyCodeTooShort"),
    expectedCloseDateFormat: t("validation.expectedCloseDateFormat"),
    invalidDate: t("validation.invalidDate"),
    invalidId: t("validation.invalidId"),
    lostReasonRequired: t("validation.lostReasonRequired"),
    lostReasonTooLong: t("validation.lostReasonTooLong"),
    stageInvalid: t("validation.stageInvalid"),
    titleRequired: t("validation.titleRequired"),
    titleTooLong: t("validation.titleTooLong"),
  }
}
