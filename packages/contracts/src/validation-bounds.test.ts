/**
 * Translated validation messages restate contract bounds, and nothing tied them together (issue #1665).
 *
 * The #1176 slices replaced English validation literals with `validation.*` keys, and the new strings spell
 * the bounds out in words: "Too big: expected string to have <=150 characters". Those numbers are copies of
 * the constants in each module's `constants.ts`, which carry `ck_*_len` comments because they move with the
 * database constraints. Change a bound and the form tells the user a limit the API no longer enforces, in
 * English and in Arabic, and every slice test still passes - they compare locale strings to each other.
 *
 * So each bound is listed here once, by the constant it restates, and both languages are checked against the
 * constant's current value. A message that states no number is left alone: "Required" needs no count, and the
 * Arabic wording often says exactly that. A message that states a number must state the current one.
 *
 * The table is the list of pairs that exist today, not a rule that every message has a bound: keys whose
 * number is semantic rather than a contract bound (a weekday ceiling, an array length, "greater than zero")
 * are deliberately absent, as is `activity.reasonTooLong`, which says 1000 while the cancel-reason constant
 * is 500 - a drift worth its own look rather than a guard that quietly encodes one of the two.
 */
import { describe, expect, it } from "vitest"

import en_activity from "./activity/locales/en.json" with { type: "json" }
import ar_activity from "./activity/locales/ar.json" with { type: "json" }
import en_attendance from "./attendance/locales/en.json" with { type: "json" }
import ar_attendance from "./attendance/locales/ar.json" with { type: "json" }
import en_campaign from "./campaign/locales/en.json" with { type: "json" }
import ar_campaign from "./campaign/locales/ar.json" with { type: "json" }
import en_expenses from "./expenses/locales/en.json" with { type: "json" }
import ar_expenses from "./expenses/locales/ar.json" with { type: "json" }
import en_item from "./item/locales/en.json" with { type: "json" }
import ar_item from "./item/locales/ar.json" with { type: "json" }
import en_lead from "./lead/locales/en.json" with { type: "json" }
import ar_lead from "./lead/locales/ar.json" with { type: "json" }
import en_leave from "./leave/locales/en.json" with { type: "json" }
import ar_leave from "./leave/locales/ar.json" with { type: "json" }
import en_opportunity from "./opportunity/locales/en.json" with { type: "json" }
import ar_opportunity from "./opportunity/locales/ar.json" with { type: "json" }
import en_selfService from "./self-service/locales/en.json" with { type: "json" }
import ar_selfService from "./self-service/locales/ar.json" with { type: "json" }
import * as activityConstants from "./activity/constants.js"
import * as attendanceConstants from "./attendance/constants.js"
import * as campaignConstants from "./campaign/constants.js"
import * as expensesConstants from "./expenses/constants.js"
import * as itemConstants from "./item/constants.js"
import * as leadConstants from "./lead/constants.js"
import * as leaveConstants from "./leave/constants.js"
import * as opportunityConstants from "./opportunity/constants.js"

interface ModuleBounds {
  name: string
  en: Record<string, unknown>
  ar: Record<string, unknown>
  bounds: Array<{ key: string; values: number[] }>
}

const MODULES: ModuleBounds[] = [
  {
    name: "activity",
    en: en_activity as Record<string, unknown>,
    ar: ar_activity as Record<string, unknown>,
    bounds: [
      { key: "titleTooShort", values: [activityConstants.ACTIVITY_TITLE_MIN_LENGTH] },
      { key: "titleTooLong", values: [activityConstants.ACTIVITY_TITLE_MAX_LENGTH] },
      { key: "bodyTooLong", values: [activityConstants.ACTIVITY_BODY_MAX_LENGTH] },
      { key: "outcomeTooLong", values: [activityConstants.ACTIVITY_OUTCOME_MAX_LENGTH] },
    ],
  },
  {
    name: "attendance",
    en: en_attendance as Record<string, unknown>,
    ar: ar_attendance as Record<string, unknown>,
    bounds: [
      { key: "textRequired", values: [attendanceConstants.ATTENDANCE_CORRECTION_REASON_MIN_LENGTH] },
      { key: "codeTooLong", values: [attendanceConstants.ATTENDANCE_SHIFT_CODE_MAX_LENGTH] },
      { key: "nameTooLong", values: [attendanceConstants.ATTENDANCE_NAME_MAX_LENGTH] },
      { key: "textTooLong", values: [attendanceConstants.ATTENDANCE_CORRECTION_REASON_MAX_LENGTH] },
      { key: "minutesTooBig", values: [attendanceConstants.ATTENDANCE_MINUTES_PER_DAY] },
    ],
  },
  {
    name: "campaign",
    en: en_campaign as Record<string, unknown>,
    ar: ar_campaign as Record<string, unknown>,
    bounds: [
      { key: "costDigits", values: [campaignConstants.CAMPAIGN_MAX_MINOR_COST_DIGITS] },
      { key: "currencyCode", values: [campaignConstants.CAMPAIGN_CURRENCY_CODE_LENGTH] },
      { key: "nameRequired", values: [campaignConstants.CAMPAIGN_NAME_MIN_LENGTH] },
      { key: "nameTooLong", values: [campaignConstants.CAMPAIGN_NAME_MAX_LENGTH] },
    ],
  },
  {
    name: "expenses",
    en: en_expenses as Record<string, unknown>,
    ar: ar_expenses as Record<string, unknown>,
    bounds: [
      { key: "purposeLength", values: [expensesConstants.EXPENSE_PURPOSE_MIN_LENGTH, expensesConstants.EXPENSE_PURPOSE_MAX_LENGTH] },
      { key: "codeLength", values: [expensesConstants.EXPENSE_CATEGORY_CODE_MIN_LENGTH, expensesConstants.EXPENSE_CATEGORY_CODE_MAX_LENGTH] },
      { key: "nameLength", values: [expensesConstants.EXPENSE_NAME_MIN_LENGTH, expensesConstants.EXPENSE_NAME_MAX_LENGTH] },
      { key: "descriptionTooLong", values: [expensesConstants.EXPENSE_DESCRIPTION_MAX_LENGTH] },
      { key: "descriptionLength", values: [expensesConstants.EXPENSE_DESCRIPTION_MIN_LENGTH, expensesConstants.EXPENSE_DESCRIPTION_MAX_LENGTH] },
      { key: "mappingKeyTooLong", values: [expensesConstants.EXPENSE_MAPPING_KEY_MAX_LENGTH] },
      { key: "linesTooMany", values: [expensesConstants.EXPENSE_CLAIM_LINES_MAX] },
      { key: "noteTooLong", values: [expensesConstants.EXPENSE_NOTE_MAX_LENGTH] },
      { key: "installmentsRange", values: [expensesConstants.EXPENSE_LOAN_INSTALLMENTS_MIN, expensesConstants.EXPENSE_LOAN_INSTALLMENTS_MAX] },
    ],
  },
  {
    name: "item",
    en: en_item as Record<string, unknown>,
    ar: ar_item as Record<string, unknown>,
    bounds: [
      { key: "nameTooShort", values: [itemConstants.ITEM_NAME_MIN_LENGTH] },
      { key: "nameTooLong", values: [itemConstants.ITEM_NAME_MAX_LENGTH] },
      { key: "descriptionTooLong", values: [itemConstants.ITEM_DESCRIPTION_MAX_LENGTH] },
      { key: "skuTooLong", values: [itemConstants.ITEM_SKU_MAX_LENGTH] },
      { key: "barcodeTooLong", values: [itemConstants.ITEM_BARCODE_MAX_LENGTH] },
    ],
  },
  {
    name: "lead",
    en: en_lead as Record<string, unknown>,
    ar: ar_lead as Record<string, unknown>,
    bounds: [
      { key: "companyNameTooLong", values: [leadConstants.LEAD_COMPANY_NAME_MAX_LENGTH] },
      { key: "contactNameRequired", values: [leadConstants.LEAD_CONTACT_NAME_MIN_LENGTH] },
      { key: "contactNameTooLong", values: [leadConstants.LEAD_CONTACT_NAME_MAX_LENGTH] },
      { key: "emailTooLong", values: [leadConstants.LEAD_EMAIL_MAX_LENGTH] },
      { key: "phoneTooLong", values: [leadConstants.LEAD_PHONE_MAX_LENGTH] },
    ],
  },
  {
    name: "leave",
    en: en_leave as Record<string, unknown>,
    ar: ar_leave as Record<string, unknown>,
    bounds: [
      { key: "codeRequired", values: [leaveConstants.LEAVE_TYPE_CODE_MIN_LENGTH] },
      { key: "codeTooLong", values: [leaveConstants.LEAVE_TYPE_CODE_MAX_LENGTH] },
      { key: "nameRequired", values: [leaveConstants.LEAVE_NAME_MIN_LENGTH] },
      { key: "nameTooLong", values: [leaveConstants.LEAVE_NAME_MAX_LENGTH] },
      { key: "reasonRequired", values: [leaveConstants.LEAVE_REASON_MIN_LENGTH] },
      { key: "reasonTooLong", values: [leaveConstants.LEAVE_REASON_MAX_LENGTH] },
    ],
  },
  {
    // The self-service leave form restates the leave module's reason bounds.
    name: "self-service",
    en: en_selfService as Record<string, unknown>,
    ar: ar_selfService as Record<string, unknown>,
    bounds: [
      { key: "reasonRequired", values: [leaveConstants.LEAVE_REASON_MIN_LENGTH] },
      { key: "reasonTooLong", values: [leaveConstants.LEAVE_REASON_MAX_LENGTH] },
    ],
  },
  {
    name: "opportunity",
    en: en_opportunity as Record<string, unknown>,
    ar: ar_opportunity as Record<string, unknown>,
    bounds: [
      { key: "currencyCodeTooLong", values: [opportunityConstants.OPPORTUNITY_CURRENCY_CODE_LENGTH] },
      { key: "currencyCodeTooShort", values: [opportunityConstants.OPPORTUNITY_CURRENCY_CODE_LENGTH] },
      { key: "lostReasonTooLong", values: [opportunityConstants.OPPORTUNITY_LOST_REASON_MAX_LENGTH] },
      { key: "titleRequired", values: [opportunityConstants.OPPORTUNITY_TITLE_MIN_LENGTH] },
      { key: "titleTooLong", values: [opportunityConstants.OPPORTUNITY_TITLE_MAX_LENGTH] },
    ],
  },

]

const validation = (messages: Record<string, unknown>, key: string): string | undefined => {
  const section = messages["validation"] as Record<string, unknown> | undefined
  const value = section?.[key]
  return typeof value === "string" ? value : undefined
}

describe("translated validation messages state the contract's bounds (#1665)", () => {
  for (const module of MODULES) {
    describe(module.name, () => {
      for (const bound of module.bounds) {
        it(`${bound.key} states ${bound.values.join(" and ")}`, () => {
          for (const [language, messages] of [
            ["en", module.en],
            ["ar", module.ar],
          ] as const) {
            const message = validation(messages, bound.key)
            expect(message, `${module.name}.${language}.validation.${bound.key} is missing`).toBeTypeOf("string")
            // No number in the message is not drift: "Required" needs no count.
            if (!/\d/.test(message!)) continue
            for (const value of bound.values) {
              expect(message, `${module.name}.${language}.validation.${bound.key} restates ${value}`).toContain(
                String(value)
              )
            }
          }
        })
      }
    })
  }
})
