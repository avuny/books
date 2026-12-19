import { eq } from "drizzle-orm"

import { plans, platformSettings, type DB, type Tx } from "@avuny/db"
import {
  DEFAULT_NEW_ORG_DEFAULTS,
  NewOrgDefaultsSchema,
  type NewOrgDefaults,
} from "@avuny/contracts/entitlement"

/**
 * The row that holds the defaults a new organization starts on (#1088). One key, one document:
 * the screen saves the whole object, so a half-written document cannot exist.
 */
export const NEW_ORG_DEFAULTS_SETTING_KEY = "org.defaults"

/**
 * Read the new-organization defaults for the creation path (#1089) and the admin screen. Same shape
 * as `loadLifecyclePolicy`: the row overrides, the code decides the fallback, and a stored value
 * that no longer parses falls back instead of half-applying.
 */
export async function loadNewOrgDefaults(tx: DB | Tx): Promise<NewOrgDefaults> {
  const [row] = await tx
    .select({ value: platformSettings.value })
    .from(platformSettings)
    .where(eq(platformSettings.key, NEW_ORG_DEFAULTS_SETTING_KEY))
  const parsed = NewOrgDefaultsSchema.safeParse(row?.value)
  if (!parsed.success) return DEFAULT_NEW_ORG_DEFAULTS
  // A document saved before `defaultApplicationKey` existed has no opinion on it, and absence is
  // not the same as the admin choosing none: `null` is that. Resolving it here means every reader -
  // the creation path and the admin screen - sees one answer.
  return {
    ...parsed.data,
    defaultApplicationKey:
      parsed.data.defaultApplicationKey === undefined
        ? DEFAULT_NEW_ORG_DEFAULTS.defaultApplicationKey
        : parsed.data.defaultApplicationKey,
  }
}

/**
 * The one writer of the new-organization defaults (#1736). The platform admin service calls it and
 * keeps the audit row, because that is the layer that knows who saved the setting and from where;
 * the e2e test-support script calls it too, so a spec that needs a paid plan for a new organisation
 * writes the setting through the same validation and the same upsert the admin screen uses rather
 * than an UPDATE of its own.
 *
 * It deliberately writes no audit row: an audit row written here would name no actor.
 */
export type NewOrgDefaultsWriteError = "DEFAULTS_INVALID" | "PLAN_NOT_FOUND"

export async function writeNewOrgDefaults(
  tx: DB | Tx,
  next: NewOrgDefaults,
  options: { updatedBy?: string | null } = {}
): Promise<{ ok: true } | { ok: false; error: NewOrgDefaultsWriteError }> {
  // The route's body schema refuses a bad shape or bound before the service runs; this repeats the
  // parse because the e2e caller has no route, and a second caller must not be able to write a
  // document the reader will not accept.
  const parsed = NewOrgDefaultsSchema.safeParse(next)
  if (!parsed.success) return { ok: false, error: "DEFAULTS_INVALID" }
  const value = parsed.data
  // The one thing the schema cannot check: that the plan code points at a plan.
  if (value.defaultPlanCode !== null) {
    const [plan] = await tx
      .select({ code: plans.code })
      .from(plans)
      .where(eq(plans.code, value.defaultPlanCode))
    if (!plan) return { ok: false, error: "PLAN_NOT_FOUND" }
  }
  const updatedBy = options.updatedBy ?? null
  await tx
    .insert(platformSettings)
    .values({ key: NEW_ORG_DEFAULTS_SETTING_KEY, value, updatedBy })
    .onConflictDoUpdate({
      target: platformSettings.key,
      set: { value, updatedBy, updatedAt: new Date() },
    })
  return { ok: true }
}
