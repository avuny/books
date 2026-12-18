import { z } from "@avuny/zod"

import { MODE_IDS } from "../modes/constants.js"
import { BA_GENERAL_BUSINESS_KEY } from "../platform-admin/business-applications.js"
import { SYSTEM_PLANS } from "./system-plans.js"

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
     * App type a new organization is assigned when no admin has saved a mode (#1785).
     *
     * A key, not a mode id: the app type is data (ERP, GYM, Dental), its own composition decides
     * which modes it carries and which of them is the default, so a new organization follows the
     * type's stable identity rather than a mode string that can drift away from it.
     *
     * Optional so a document saved before this field existed still parses; absent means "no opinion",
     * which is exactly when the shipped default applies. An explicit null is an admin saying none.
     */
    defaultAppTypeKey: z.string().trim().min(1).max(64).nullable().optional(),
  })
  .strict()

export type NewOrgDefaults = z.infer<typeof NewOrgDefaultsSchema>

/**
 * Today's behaviour, read from the declarations the rest of the code already uses rather than
 * copied: the plan the catalog flags `isDefaultForNewOrgs` and that plan's trial length. Nothing
 * changes until an admin saves a row, which is what makes the settings safe to land before the
 * creation path that consumes them.
 */
const starterPlan = SYSTEM_PLANS.find((p) => p.isDefaultForNewOrgs)

export const DEFAULT_NEW_ORG_DEFAULTS: NewOrgDefaults = {
  defaultPlanCode: starterPlan?.code ?? null,
  trialDays: starterPlan?.trialDays ?? NEW_ORG_TRIAL_DAYS_MIN,
  defaultAppMode: null,
  // General Business is the ERP app type, the one the tenant seed publishes in every environment
  // (#1229, #1269). Shipping it here is what makes a brand-new organization come up with a mode and
  // a switcher instead of an empty shell; the admin's saved mode still wins when one is configured.
  defaultAppTypeKey: BA_GENERAL_BUSINESS_KEY,
}
