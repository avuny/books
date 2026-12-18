import { eq } from "drizzle-orm"

import { platformSettings, type DB, type Tx } from "@avuny/db"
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
