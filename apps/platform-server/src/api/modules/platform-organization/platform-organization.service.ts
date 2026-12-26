import {
  decodeKeysetCursor,
  encodeKeysetCursor,
} from "../../../lib/keyset-cursor.js"
import {
  and,
  asc,
  count,
  desc,
  eq,
  ilike,
  inArray,
  isNull,
  lt,
  or,
  sql,
} from "@avuny/db"
import {
  organizationEntitlementOverrides,
  organizationEntitlements,
  organizationModules,
  organizationUsers,
  organizations,
  planVersions,
  plans,
  subscriptions,
  userIdentifiers,
  type DB,
  type PlatformAdmin,
  type Tx,
} from "@avuny/db"
import {
  PLATFORM_AUDIT_ACTIONS,
  PlatformOrganizationErrorCode as Code,
  type PlatformAssignPlan,
  type PlatformExtendTrial,
  type PlatformRemoveOverride,
  type PlatformSetOverride,
  type PlatformOrganizationDetail,
  type PlatformOrganizationList,
  type PlatformOrganizationListItem,
  type PlatformOrganizationListQuery,
  type PlatformOrganizationStatusChange,
} from "@avuny/contracts/platform-admin"
import {
  SUBSCRIPTION_LIVE_STATUSES,
  type AccessState,
} from "@avuny/contracts/entitlement"
import { fail, ok, type Result } from "@avuny/utils"
import { readLimitUsage } from "./platform-organization.usage.js"
import { readOrganizationTimeline } from "./platform-organization.timeline.js"
import {
  assignPlanByAdmin,
  deriveAccessState,
  extendTrial,
  loadLifecyclePolicy,
  orgExceedsFallbackPlan,
  recomputeEntitlements,
  removeOverride,
  setOverride,
} from "@avuny/entitlements"
import { writePlatformAudit } from "../platform-auth/platform-auth.audit.js"
import type { RequestContext } from "../platform-auth/platform-auth.service.js"

/**
 * Organization screens, read only (A4-01). PA-R13: server-side keyset pagination, no unbounded
 * list. PA-R14: account metadata and counts only, no business data and no secrets.
 */

type R<T> = Result<T, Code>
const iso = (d: Date | null | undefined) => (d ? d.toISOString() : null)
const LIVE = SUBSCRIPTION_LIVE_STATUSES

/** Owner email and plan info for a page of organizations, in two queries (no N+1). */
async function enrich(db: DB, ids: string[]) {
  if (ids.length === 0)
    return {
      owners: new Map(),
      members: new Map(),
      subs: new Map(),
      access: new Map(),
    }
  const owners = new Map<string, string>()
  const ownerRows = await db
    .select({ orgId: organizationUsers.orgId, email: userIdentifiers.value })
    .from(organizationUsers)
    .innerJoin(
      userIdentifiers,
      and(
        eq(userIdentifiers.userId, organizationUsers.userId),
        eq(userIdentifiers.type, "email"),
        eq(userIdentifiers.isPrimary, true)
      )
    )
    .where(
      and(
        inArray(organizationUsers.orgId, ids),
        eq(organizationUsers.type, "owner")
      )
    )
  for (const r of ownerRows) owners.set(r.orgId, r.email)

  const members = new Map<string, number>()
  const memberRows = await db
    .select({ orgId: organizationUsers.orgId, n: count() })
    .from(organizationUsers)
    .where(
      and(
        inArray(organizationUsers.orgId, ids),
        eq(organizationUsers.isActive, true)
      )
    )
    .groupBy(organizationUsers.orgId)
  for (const r of memberRows) members.set(r.orgId, Number(r.n))

  const subs = new Map<string, { status: string; planName: string }>()
  const subRows = await db
    .select({
      orgId: subscriptions.orgId,
      status: subscriptions.status,
      planName: plans.name,
    })
    .from(subscriptions)
    .innerJoin(plans, eq(plans.id, subscriptions.planId))
    .where(
      and(
        inArray(subscriptions.orgId, ids),
        inArray(subscriptions.status, [...LIVE])
      )
    )
  for (const r of subRows)
    subs.set(r.orgId, { status: r.status, planName: r.planName })

  const access = new Map<string, string>()
  const accessRows = await db
    .select({
      orgId: organizationEntitlements.orgId,
      state: organizationEntitlements.accessState,
    })
    .from(organizationEntitlements)
    .where(inArray(organizationEntitlements.orgId, ids))
  for (const r of accessRows) access.set(r.orgId, r.state)
  return { owners, members, subs, access }
}

export async function listOrganizations(
  db: DB,
  q: PlatformOrganizationListQuery
): Promise<R<PlatformOrganizationList>> {
  const cursor = q.cursor ? decodeKeysetCursor(q.cursor) : null
  if (q.cursor && !cursor)
    return fail({ error: Code.INVALID_CURSOR, msg: "Invalid cursor" })

  const term = q.search ? `%${q.search.replace(/[\\%_]/g, "\\$&")}%` : null
  const conds = [
    isNull(organizations.deletedAt),
    q.status ? eq(organizations.status, q.status) : undefined,
    q.country
      ? eq(organizations.countryCode, q.country.toUpperCase())
      : undefined,
    term
      ? or(
          ilike(organizations.name, term),
          ilike(organizations.code, term),
          sql`exists (select 1 from ${organizationUsers} ou
              join ${userIdentifiers} ui on ui.user_id = ou.user_id and ui.type = 'email'
              where ou.org_id = ${organizations.id} and ou.type = 'owner' and ui.value ilike ${term})`
        )
      : undefined,
    cursor
      ? or(
          lt(organizations.createdAt, cursor.createdAt),
          and(
            eq(organizations.createdAt, cursor.createdAt),
            lt(organizations.id, cursor.id)
          )
        )
      : undefined,
  ].filter((c) => c !== undefined)

  const rows = await db
    .select()
    .from(organizations)
    .where(and(...conds))
    .orderBy(desc(organizations.createdAt), desc(organizations.id))
    .limit(q.limit + 1)

  const page = rows.slice(0, q.limit)
  const extra = await enrich(
    db,
    page.map((r) => r.id)
  )
  const items: PlatformOrganizationListItem[] = page.map((r) => ({
    id: r.id,
    code: r.code,
    name: r.name,
    status: r.status,
    countryCode: r.countryCode,
    createdAt: r.createdAt.toISOString(),
    ownerEmail: extra.owners.get(r.id) ?? null,
    memberCount: extra.members.get(r.id) ?? 0,
    planName: extra.subs.get(r.id)?.planName ?? null,
    subscriptionStatus: extra.subs.get(r.id)?.status ?? null,
    accessState: extra.access.get(r.id) ?? null,
  }))
  const last = page[page.length - 1]
  return ok({
    data: {
      items,
      nextCursor:
        rows.length > q.limit && last
          ? encodeKeysetCursor(last.createdAt, last.id)
          : null,
    },
  })
}

export async function getOrganization(
  db: DB,
  orgId: string
): Promise<R<PlatformOrganizationDetail>> {
  const [org] = await db
    .select()
    .from(organizations)
    .where(and(eq(organizations.id, orgId), isNull(organizations.deletedAt)))
  if (!org)
    return fail({
      error: Code.ORGANIZATION_NOT_FOUND,
      msg: "Organization not found",
    })

  const extra = await enrich(db, [orgId])

  const memberRows = await db
    .select({
      type: organizationUsers.type,
      active: organizationUsers.isActive,
      n: count(),
    })
    .from(organizationUsers)
    .where(eq(organizationUsers.orgId, orgId))
    .groupBy(organizationUsers.type, organizationUsers.isActive)
  const members = { owner: 0, managed: 0, portal: 0, inactive: 0 }
  for (const r of memberRows) {
    if (!r.active) members.inactive += Number(r.n)
    else members[r.type as "owner" | "managed" | "portal"] += Number(r.n)
  }

  const [sub] = await db
    .select({
      id: subscriptions.id,
      status: subscriptions.status,
      planCode: plans.code,
      versionId: subscriptions.planVersionId,
      pendingId: subscriptions.pendingPlanVersionId,
      trialEndsAt: subscriptions.trialEndsAt,
      currentPeriodStart: subscriptions.currentPeriodStart,
      currentPeriodEnd: subscriptions.currentPeriodEnd,
      cancelAtPeriodEnd: subscriptions.cancelAtPeriodEnd,
    })
    .from(subscriptions)
    .innerJoin(plans, eq(plans.id, subscriptions.planId))
    .where(
      and(
        eq(subscriptions.orgId, orgId),
        inArray(subscriptions.status, [...LIVE])
      )
    )
    .limit(1)
  const versionIds = [sub?.versionId, sub?.pendingId].filter(
    (v): v is string => !!v
  )
  const versions = versionIds.length
    ? await db
        .select({ id: planVersions.id, version: planVersions.version })
        .from(planVersions)
        .where(inArray(planVersions.id, versionIds))
    : []
  const versionOf = (id: string | null | undefined) =>
    versions.find((v) => v.id === id)?.version ?? null

  const modules = await db
    .select({
      key: organizationModules.moduleKey,
      enabled: organizationModules.enabled,
    })
    .from(organizationModules)
    .where(eq(organizationModules.orgId, orgId))
    .orderBy(asc(organizationModules.moduleKey))
  const overrides = await db
    .select({
      key: organizationEntitlementOverrides.key,
      value: organizationEntitlementOverrides.value,
      reason: organizationEntitlementOverrides.reason,
      expiresAt: organizationEntitlementOverrides.expiresAt,
    })
    .from(organizationEntitlementOverrides)
    .where(eq(organizationEntitlementOverrides.orgId, orgId))
    .orderBy(asc(organizationEntitlementOverrides.key))
  const [snap] = await db
    .select({
      version: organizationEntitlements.version,
      resolved: organizationEntitlements.resolved,
    })
    .from(organizationEntitlements)
    .where(eq(organizationEntitlements.orgId, orgId))

  // `resolved` holds the whole snapshot, `{ modules, features, featureStates, limits, accessState }`
  // (recompute.ts `toStored`), so the limits sit one level down rather than as flat keys.
  const stored = snap?.resolved as
    { limits?: Record<string, number> } | null | undefined
  const limits = Object.entries(stored?.limits ?? {})
    .filter((entry): entry is [string, number] => typeof entry[1] === "number")
    .map(([key, value]) => ({ key, value }))
    .sort((a, b) => a.key.localeCompare(b.key))
  const usage = await readLimitUsage(db, {
    orgId,
    timezone: org.timezone,
    keys: limits.map((l) => l.key),
    activeMembers: members.owner + members.managed + members.portal,
  })
  const timeline = await readOrganizationTimeline(db, { orgId })

  return ok({
    data: {
      id: org.id,
      code: org.code,
      name: org.name,
      status: org.status,
      countryCode: org.countryCode,
      createdAt: org.createdAt.toISOString(),
      ownerEmail: extra.owners.get(orgId) ?? null,
      memberCount: extra.members.get(orgId) ?? 0,
      planName: extra.subs.get(orgId)?.planName ?? null,
      subscriptionStatus: extra.subs.get(orgId)?.status ?? null,
      accessState: extra.access.get(orgId) ?? null,
      defaultCurrency: org.defaultCurrency,
      timezone: org.timezone,
      trialUsedAt: iso(org.trialUsedAt),
      limitsGraceUntil: iso(org.limitsGraceUntil),
      members,
      subscription: sub
        ? {
            id: sub.id,
            status: sub.status,
            planCode: sub.planCode,
            planVersion: versionOf(sub.versionId),
            pendingPlanVersion: versionOf(sub.pendingId),
            trialEndsAt: iso(sub.trialEndsAt),
            currentPeriodStart: iso(sub.currentPeriodStart),
            currentPeriodEnd: iso(sub.currentPeriodEnd),
            cancelAtPeriodEnd: sub.cancelAtPeriodEnd,
          }
        : null,
      modules,
      overrides: overrides.map((o) => ({ ...o, expiresAt: iso(o.expiresAt) })),
      limits: limits.map((l) => ({
        ...l,
        ...(usage.get(l.key) ?? { used: null, usedPeriod: null }),
      })),
      timeline,
      entitlementsVersion: snap?.version ?? null,
      appTypeId: org.appTypeId,
    },
  })
}

type Actor = PlatformAdmin
type Mapped<T> = Promise<R<T>>

const failCode = (code: string) => fail({ error: code as Code, msg: code })

/** Back office actions (A4-02). Each runs in one transaction with its platform audit row. */
export async function assignPlan(
  db: DB,
  admin: Actor,
  orgId: string,
  input: PlatformAssignPlan,
  ctx: RequestContext
): Mapped<PlatformOrganizationDetail> {
  const res = await db.transaction(async (tx) => {
    const [org] = await tx
      .select({ id: organizations.id })
      .from(organizations)
      .where(eq(organizations.id, orgId))
    if (!org) return Code.ORGANIZATION_NOT_FOUND
    const r = await assignPlanByAdmin(tx, {
      orgId,
      planId: input.planId,
      reason: input.reason,
    })
    if (!r.ok) return r.code
    await writePlatformAudit(tx, {
      adminId: admin.id,
      action: PLATFORM_AUDIT_ACTIONS.ORG_PLAN_ASSIGNED,
      resource: "platform-organization",
      resourceId: orgId,
      after: { planId: input.planId, reason: input.reason },
      ipAddress: ctx.ipAddress,
    })
    return null
  })
  if (res) return failCode(res)
  return getOrganization(db, orgId)
}

export async function extendOrgTrial(
  db: DB,
  admin: Actor,
  orgId: string,
  input: PlatformExtendTrial,
  ctx: RequestContext
): Mapped<PlatformOrganizationDetail> {
  const res = await db.transaction(async (tx) => {
    const [org] = await tx
      .select({ id: organizations.id })
      .from(organizations)
      .where(eq(organizations.id, orgId))
    if (!org) return Code.ORGANIZATION_NOT_FOUND
    const r = await extendTrial(tx, {
      orgId,
      days: input.days,
      reason: input.reason,
    })
    if (!r.ok) return r.code
    await writePlatformAudit(tx, {
      adminId: admin.id,
      action: PLATFORM_AUDIT_ACTIONS.ORG_TRIAL_EXTENDED,
      resource: "platform-organization",
      resourceId: orgId,
      after: {
        days: input.days,
        trialEndsAt: r.trialEndsAt.toISOString(),
        reason: input.reason,
      },
      ipAddress: ctx.ipAddress,
    })
    return null
  })
  if (res) return failCode(res)
  return getOrganization(db, orgId)
}

export async function setOrgOverride(
  db: DB,
  admin: Actor,
  orgId: string,
  input: PlatformSetOverride,
  ctx: RequestContext
): Mapped<PlatformOrganizationDetail> {
  const res = await db.transaction(async (tx) => {
    const [org] = await tx
      .select({ id: organizations.id })
      .from(organizations)
      .where(eq(organizations.id, orgId))
    if (!org) return Code.ORGANIZATION_NOT_FOUND
    const r = await setOverride(tx, {
      orgId,
      key: input.key,
      value: input.value,
      reason: input.reason,
      expiresAt: input.expiresAt ? new Date(input.expiresAt) : null,
      grantedBy: admin.id,
    })
    if (!r.ok) return r.code
    await writePlatformAudit(tx, {
      adminId: admin.id,
      action: PLATFORM_AUDIT_ACTIONS.ORG_OVERRIDE_SET,
      resource: "platform-organization",
      resourceId: orgId,
      after: {
        key: input.key,
        value: input.value,
        reason: input.reason,
        expiresAt: input.expiresAt ?? null,
      },
      ipAddress: ctx.ipAddress,
    })
    return null
  })
  if (res) return failCode(res)
  return getOrganization(db, orgId)
}

export async function removeOrgOverride(
  db: DB,
  admin: Actor,
  orgId: string,
  input: PlatformRemoveOverride,
  ctx: RequestContext
): Mapped<PlatformOrganizationDetail> {
  const res = await db.transaction(async (tx) => {
    const [org] = await tx
      .select({ id: organizations.id })
      .from(organizations)
      .where(eq(organizations.id, orgId))
    if (!org) return Code.ORGANIZATION_NOT_FOUND
    const r = await removeOverride(tx, {
      orgId,
      key: input.key,
      reason: input.reason,
    })
    if (!r.ok) return r.code
    await writePlatformAudit(tx, {
      adminId: admin.id,
      action: PLATFORM_AUDIT_ACTIONS.ORG_OVERRIDE_REMOVED,
      resource: "platform-organization",
      resourceId: orgId,
      after: { key: input.key, reason: input.reason },
      ipAddress: ctx.ipAddress,
    })
    return null
  })
  if (res) return failCode(res)
  return getOrganization(db, orgId)
}

/**
 * The access state an unsuspended organization returns to (A4-02a). Derived from the live
 * subscription with `orgSuspended` false, so an organization that was past due comes back to grace
 * or restricted rather than to full: lifting a suspension does not clear a money problem (SPEC 3.3).
 */
async function accessStateAfterSuspension(
  tx: DB | Tx,
  orgId: string,
  now: Date
): Promise<AccessState> {
  const [sub] = await tx
    .select({
      status: subscriptions.status,
      trialEndsAt: subscriptions.trialEndsAt,
      trialLapsedAt: subscriptions.trialLapsedAt,
      currentPeriodStart: subscriptions.currentPeriodStart,
      currentPeriodEnd: subscriptions.currentPeriodEnd,
      cancelAtPeriodEnd: subscriptions.cancelAtPeriodEnd,
      canceledAt: subscriptions.canceledAt,
      pastDueSince: subscriptions.pastDueSince,
      lastEventAt: subscriptions.lastEventAt,
    })
    .from(subscriptions)
    // The newest subscription whatever its status, not just a live one: a lapsed trial is `canceled`,
    // so a live-status filter would find no row here and `deriveAccessState` would answer "full" for
    // a null state, handing a lapsed organization write access the moment an admin unsuspends it.
    .where(eq(subscriptions.orgId, orgId))
    .orderBy(desc(subscriptions.createdAt))
    .limit(1)
  const policy = await loadLifecyclePolicy(tx)
  // SPEC 3.2, R8: `restricted` only for what exceeds the fallback plan. Hardcoding `false` here meant
  // an unsuspend wrote `full` over the state the lifecycle had just computed for an ended
  // subscription, and `access-gate.ts` refuses writes only on `restricted`, so the organization
  // started writing again (agent-002 found this on #2208).
  return deriveAccessState(
    {
      state: sub ?? null,
      orgSuspended: false,
      overDefaultPlan: await orgExceedsFallbackPlan(tx, orgId),
      now,
    },
    policy
  )
}

/**
 * Suspend or lift the suspension of one organization (A4-02a). Suspension is a platform admin
 * action for fraud or abuse (SPEC 3.3): the organization status becomes `suspended`, the entitlement
 * snapshot's access state becomes `suspended`, and the change is audited with its reason. Nothing is
 * deleted, and unsuspend returns the state the subscription implies.
 */
async function setOrganizationSuspended(
  db: DB,
  admin: Actor,
  orgId: string,
  input: PlatformOrganizationStatusChange,
  ctx: RequestContext,
  suspend: boolean
): Mapped<PlatformOrganizationDetail> {
  const res = await db.transaction(async (tx) => {
    const [org] = await tx
      .select({ status: organizations.status })
      .from(organizations)
      .where(and(eq(organizations.id, orgId), isNull(organizations.deletedAt)))
      .for("update")
    if (!org) return Code.ORGANIZATION_NOT_FOUND
    if (org.status === "closed") return Code.ORGANIZATION_CLOSED
    if (suspend && org.status === "suspended")
      return Code.ORGANIZATION_SUSPENDED
    if (!suspend && org.status !== "suspended")
      return Code.ORGANIZATION_NOT_SUSPENDED

    const now = new Date()
    const status = suspend ? "suspended" : "active"
    const accessState: AccessState = suspend
      ? "suspended"
      : await accessStateAfterSuspension(tx, orgId, now)

    await tx
      .update(organizations)
      .set({ status, updatedAt: now })
      .where(eq(organizations.id, orgId))
    await recomputeEntitlements(tx, orgId, {
      now,
      cause: suspend ? "platform_admin_suspend" : "platform_admin_unsuspend",
      reason: input.reason,
      accessState,
    })
    await writePlatformAudit(tx, {
      adminId: admin.id,
      action: suspend
        ? PLATFORM_AUDIT_ACTIONS.ORG_SUSPENDED
        : PLATFORM_AUDIT_ACTIONS.ORG_UNSUSPENDED,
      resource: "platform-organization",
      resourceId: orgId,
      before: { status: org.status },
      after: { status, accessState, reason: input.reason },
      ipAddress: ctx.ipAddress,
    })
    return null
  })
  if (res) return failCode(res)
  return getOrganization(db, orgId)
}

export async function suspendOrganization(
  db: DB,
  admin: Actor,
  orgId: string,
  input: PlatformOrganizationStatusChange,
  ctx: RequestContext
): Mapped<PlatformOrganizationDetail> {
  return setOrganizationSuspended(db, admin, orgId, input, ctx, true)
}

export async function unsuspendOrganization(
  db: DB,
  admin: Actor,
  orgId: string,
  input: PlatformOrganizationStatusChange,
  ctx: RequestContext
): Mapped<PlatformOrganizationDetail> {
  return setOrganizationSuspended(db, admin, orgId, input, ctx, false)
}
