import { type DB, type PlatformAdmin } from "@avuny/db"
import {
  PLATFORM_AUDIT_ACTIONS,
  PlatformSettingsErrorCode as Code,
} from "@avuny/contracts/platform-admin"
import { type NewOrgDefaults } from "@avuny/contracts/entitlement"
import {
  NEW_ORG_DEFAULTS_SETTING_KEY,
  loadNewOrgDefaults,
  writeNewOrgDefaults,
} from "@avuny/entitlements"
import { fail, ok, type Result } from "@avuny/utils"

import { writePlatformAudit } from "../platform-auth/platform-auth.audit.js"
import type { RequestContext } from "../platform-auth/platform-auth.service.js"

/**
 * Platform-wide defaults a new organization starts on (#1088): the plan, the trial length and the
 * app mode. They are rows in `platform_settings`, read through `loadNewOrgDefaults`, so the admin
 * screen and the creation path (#1089) cannot disagree about the fallback.
 *
 * A save replaces the whole document: three fields in one row, written in one transaction with the
 * audit row that records what changed.
 */

type R<T> = Result<T, Code>

export async function getNewOrgDefaults(db: DB): Promise<R<NewOrgDefaults>> {
  return ok({ data: await loadNewOrgDefaults(db) })
}

export async function putNewOrgDefaults(
  db: DB,
  admin: PlatformAdmin,
  next: NewOrgDefaults,
  ctx: RequestContext
): Promise<R<NewOrgDefaults>> {
  // The shape, the bounds and the plan-exists check live in `writeNewOrgDefaults`, the one writer
  // that this service and the creation path's tests share (#1736). This function owns what that
  // layer cannot: the audit row, because it is the layer that knows who saved the setting and from
  // where.
  const before = await loadNewOrgDefaults(db)
  const written = await db.transaction(async (tx) => {
    const result = await writeNewOrgDefaults(tx, next, { updatedBy: admin.id })
    if (!result.ok) return result
    await writePlatformAudit(tx, {
      adminId: admin.id,
      action: PLATFORM_AUDIT_ACTIONS.NEW_ORG_DEFAULTS_UPDATED,
      resource: "platform-settings",
      resourceId: NEW_ORG_DEFAULTS_SETTING_KEY,
      before: { ...before },
      after: { ...next },
      ipAddress: ctx.ipAddress,
    })
    return result
  })
  if (!written.ok) {
    if (written.error === "PLAN_NOT_FOUND") {
      return fail({
        error: Code.PLAN_NOT_FOUND,
        msg: `No plan with the code "${next.defaultPlanCode}"`,
      })
    }
    // The route's body schema refuses a bad shape before this runs, so reaching here is a
    // programming error rather than a request the caller could have made.
    throw new Error("new-organization defaults failed their own schema after validation")
  }
  return ok({ data: next })
}
