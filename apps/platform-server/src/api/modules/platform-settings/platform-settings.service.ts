import { eq } from "@avuny/db"
import { plans, platformSettings, type DB, type PlatformAdmin } from "@avuny/db"
import {
  PLATFORM_AUDIT_ACTIONS,
  PlatformSettingsErrorCode as Code,
} from "@avuny/contracts/platform-admin"
import {
  NewOrgDefaultsSchema,
  type NewOrgDefaults,
} from "@avuny/contracts/entitlement"
import {
  NEW_ORG_DEFAULTS_SETTING_KEY,
  loadNewOrgDefaults,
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
  input: unknown,
  ctx: RequestContext
): Promise<R<NewOrgDefaults>> {
  const parsed = NewOrgDefaultsSchema.safeParse(input)
  if (!parsed.success) {
    return fail({
      error: Code.INVALID_DEFAULTS,
      msg: parsed.error.issues
        .map((issue) => `${issue.path.join(".") || "defaults"}: ${issue.message}`)
        .join("; "),
    })
  }
  const next = parsed.data

  // A plan code that no plan carries would make the creation path start nothing, so it is refused
  // here rather than at the first organization created afterwards.
  if (next.defaultPlanCode !== null) {
    const [plan] = await db
      .select({ code: plans.code })
      .from(plans)
      .where(eq(plans.code, next.defaultPlanCode))
    if (!plan) {
      return fail({
        error: Code.PLAN_NOT_FOUND,
        msg: `No plan with the code "${next.defaultPlanCode}"`,
      })
    }
  }

  const before = await loadNewOrgDefaults(db)
  await db.transaction(async (tx) => {
    await tx
      .insert(platformSettings)
      .values({
        key: NEW_ORG_DEFAULTS_SETTING_KEY,
        value: next,
        updatedBy: admin.id,
      })
      .onConflictDoUpdate({
        target: platformSettings.key,
        set: { value: next, updatedBy: admin.id, updatedAt: new Date() },
      })
    await writePlatformAudit(tx, {
      adminId: admin.id,
      action: PLATFORM_AUDIT_ACTIONS.NEW_ORG_DEFAULTS_UPDATED,
      resource: "platform-settings",
      resourceId: NEW_ORG_DEFAULTS_SETTING_KEY,
      before: { ...before },
      after: { ...next },
      ipAddress: ctx.ipAddress,
    })
  })
  return ok({ data: next })
}
