import { z } from "@avuny/zod"

import { MODE_IDS } from "../modes/constants.js"
import { BA_GENERAL_BUSINESS_KEY } from "../platform-admin/business-applications.js"
import { NEW_ORG_PLAN_CODE, SYSTEM_PLANS } from "./system-plans.js"

/**
 * The defaults a new organization starts on (#1088), stored as one `platform_settings` row under
 * `org.defaults` and edited in the platform admin app. The code owns the shape and the fallback
 * value; the row only overrides it, the same way `billing.lifecycle` does.
 *
 * The default app type is deliberately absent: nothing in the repository defines an app type yet
 * (`docs/architecture/APP-TYPES-MODES-PLANS.md` records that gap), so a field here would have no
 * values to hold. The creation path that reads these is a separate issue (#1089).
 */

/** Bounds the screen and the API both stop at, so a save is refused at the same number in both. */
export const NEW_ORG_TRIAL_DAYS_MIN = 0
export const NEW_ORG_TRIAL_DAYS_MAX = 90

export const NewOrgDefaultsSchema = z
  .object({
    /** Code of the plan a new organization lands on. Null means none is picked. */
    defaultPlanCode: z.string().trim().min(1).max(64).nullable(),
    /** Days of trial a new organization gets. 0 means no trial. */
    trialDays: z
      .number()
      .int()
      .min(NEW_ORG_TRIAL_DAYS_MIN)
      .max(NEW_ORG_TRIAL_DAYS_MAX),
    /** App mode a new organization opens in. Null means the organization starts with none. */
    defaultAppMode: z.enum(MODE_IDS).nullable(),
    /**
     * Application a new organization is assigned when no admin has saved a mode (#1785).
     *
     * A key, not a mode id: the application is data, its composition decides which modes it carries
     * and which of them is the default, so a new organization follows the application's own identity
     * rather than a mode string that can drift away from it.
     *
     * Optional so a document saved before this field existed still parses; absent means "no opinion",
     * which is exactly when the shipped default applies. An explicit null is an admin saying none.
     */
    defaultApplicationKey: z.string().trim().min(1).max(64).nullable().optional(),
  })
  .strict()

export type NewOrgDefaults = z.infer<typeof NewOrgDefaultsSchema>

/**
 * Today's behaviour, read from the declarations the rest of the code already uses rather than
 * copied: the plan a new organization lands on (`NEW_ORG_PLAN_CODE`, Pro since #1919) and that
 * plan's own trial length. Nothing changes until an admin saves a row, which is what makes the
 * settings safe to land before the creation path that consumes them.
 *
 * It used to read `isDefaultForNewOrgs` instead. That flag marks the plan a lapsed or over-limit
 * organization falls back to - Free - so a new tenant started on Free, and with a configured trial
 * length it started a trial of Free: sales off, no Sales mode, no first sale (#1919). The fallback
 * plan and the starting plan are different questions and now have different answers.
 */
const starterPlan = SYSTEM_PLANS.find((p) => p.code === NEW_ORG_PLAN_CODE)

export const DEFAULT_NEW_ORG_DEFAULTS: NewOrgDefaults = {
  defaultPlanCode: starterPlan?.code ?? null,
  trialDays: starterPlan?.trialDays ?? NEW_ORG_TRIAL_DAYS_MIN,
  defaultAppMode: null,
  // General Business is the application the tenant seed publishes in every environment (#1229,
  // #1269). Shipping it here is what makes a brand-new organization come up with a mode and a
  // switcher instead of an empty shell; the admin's saved mode still wins when one is configured.
  defaultApplicationKey: BA_GENERAL_BUSINESS_KEY,
}
