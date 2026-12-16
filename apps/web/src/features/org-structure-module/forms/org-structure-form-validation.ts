import type { TFunction } from "i18next"

/**
 * Already-translated validation messages for the org-structure forms
 * (department, position, branch and grade create/update), built by the
 * containers from the `org-structure` namespace (`copy.validation.*`,
 * the org-structure locale files) and passed into the schema
 * factories. The schemas take only strings: no `t()`, no locale
 * branch, and no code naming any locale.
 *
 * English values are byte-identical to what the forms showed before
 * this change (the explicit literals, plus zod's own defaults for the
 * required / length / number / int / range / status checks); only the
 * Arabic values are new. The length and range messages bake in the
 * form bounds (the `*_MIN` / `*_MAX` constants in
 * `org-structure-form-schema.ts`), so changing a bound means updating
 * these strings in both locale files.
 */
export type OrgStructureFormValidationStrings = {
  addressTooLong: string
  codeTooLong: string
  headcountTooBig: string
  invalidId: string
  invalidNumber: string
  nameTooLong: string
  notInteger: string
  numberTooSmall: string
  rankTooBig: string
  rankTooSmall: string
  salaryBandInvalid: string
  statusInvalid: string
  textRequired: string
}

/** Validation messages from the org-structure locale files, already translated. */
export function orgStructureValidationCopy(
  t: TFunction<"org-structure">
): OrgStructureFormValidationStrings {
  return {
    addressTooLong: t("validation.addressTooLong"),
    codeTooLong: t("validation.codeTooLong"),
    headcountTooBig: t("validation.headcountTooBig"),
    invalidId: t("validation.invalidId"),
    invalidNumber: t("validation.invalidNumber"),
    nameTooLong: t("validation.nameTooLong"),
    notInteger: t("validation.notInteger"),
    numberTooSmall: t("validation.numberTooSmall"),
    rankTooBig: t("validation.rankTooBig"),
    rankTooSmall: t("validation.rankTooSmall"),
    salaryBandInvalid: t("validation.salaryBandInvalid"),
    statusInvalid: t("validation.statusInvalid"),
    textRequired: t("validation.textRequired"),
  }
}
