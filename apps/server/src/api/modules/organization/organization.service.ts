import { ok, fail } from "@avuny/utils"
import { logger } from "@avuny/logger"
import {
  NEW_ORG_DEFAULTS_SETTING_KEY,
  loadNewOrgDefaults,
  recomputeEntitlements,
  startSubscription,
} from "@avuny/entitlements"
import {
  DEFAULT_NEW_ORG_DEFAULTS,
  FALLBACK_PLAN_CODE,
  NewOrgDefaultsSchema,
} from "@avuny/contracts/entitlement"
import {
  adoptApplicationType,
  assignFirstOrganizationApplication,
  eq,
  lockOrganization,
  plans,
  platformSettings,
  publishedApplicationForKey,
  publishedApplicationForMode,
  type Tx,
} from "@avuny/db"
import {
  ActivityLogAction,
  OrganizationErrorCode as Err,
  RESERVED_ORGANIZATION_CODES,
  type CreateOrganizationInput,
  type OrganizationDto,
  type OrganizationListQuery,
  type UpdateOrganizationInput,
  type PermissionKey,
} from "@avuny/contracts"
import {
  isUniqueViolation,
  referenceMissingField,
} from "./organization.repository.js"
import { toOrganizationDto } from "./organization.mapper.js"
import { seedInventoryDefaults } from "../warehouse/warehouse.defaults.js"
import { seedOperationalBranchDefaults } from "../operational-branch/operational-branch.defaults.js"
import { seedUnitConversionDefaults } from "../unit-conversion/unit-conversion.seed.js"
import { accountingService } from "../accounting/deps.js"
import type { OrganizationServiceDeps } from "./organization.types.js"

export type {
  CreateOrganizationInput,
  UpdateOrganizationInput,
  OrganizationListQuery,
  OrganizationDto,
}

/* ---------- constants ---------- */

const CACHE_TTL_SECONDS = 300
const DEFAULT_PAGE_SIZE = 20
const MAX_PAGE_SIZE = 100

/** Subdomain labels that must never become an organization code. */
const RESERVED_CODES = new Set<string>(RESERVED_ORGANIZATION_CODES)

const cacheKey = (id: string) => `organization:${id}`
const clamp = (n: number, min: number, max: number) =>
  Math.min(Math.max(n, min), max)

/**
 * Subscribe a new organization on the platform's configured default plan, with the configured trial
 * length (#1089). Returns false when nothing was started, and the caller then falls back to exactly
 * what creation did before this change: resolve whatever plan is flagged
 * `metadata.defaultForNewOrgs`.
 *
 * **The fallback is the shipped default, and it is now consumed unconditionally.** `loadNewOrgDefaults`
 * answers with `DEFAULT_NEW_ORG_DEFAULTS` - the starter plan and its trial length - when no admin
 * has saved the setting or the saved document no longer parses. That used to be refused here,
 * because falling back would have contradicted #1039's invariant; with #1736 landed the invariant
 * runs the other way: an organization with no subscription resolves with no modules, so a creation
 * path that declines to subscribe produces an organization with nothing at all. Subscribing to the
 * shipped default is therefore the only behaviour that leaves a new organization usable on a
 * database where nobody has saved the row, which is exactly the clone in #1785.
 *
 * **A configured trial that cannot be granted starts nothing.** `requireTrial` refuses a subscription
 * with no trial, so an owner who already used theirs (Q11) falls back to the pre-#1089 behaviour
 * instead of receiving the configured plan for free and indefinitely - a `created` subscription has
 * no period end and nothing for the lifecycle sweep (#188) to act on. An admin who saved
 * `trialDays: 0` still gets a subscription, because that is the intent they stated.
 *
 * The snapshot is written by the subscription path itself (`trial_started` or
 * `subscription_created`), which is why this runs before the recompute below rather than after it:
 * a snapshot written first would describe the fallback plan, not the subscription.
 */
const startDefaultSubscription = async (tx: Tx, orgId: string) => {
  const defaults = await loadNewOrgDefaults(tx)
  if (!defaults.defaultPlanCode) return false
  // A saved `org.defaults` row outranks the shipped default - that is the point of the setting - so
  // an environment can go on starting organizations on a plan the code no longer ships for new
  // organizations. The symptom is #1919 itself: a trial that resolves Free's modules, sales off, no
  // first sale. Left silent, a fixed creation path and a saved row that disagrees look identical,
  // and the fix gets read as having failed. One structured line per creation makes the override
  // visible at the moment it decides the outcome.
  if (defaults.defaultPlanCode !== DEFAULT_NEW_ORG_DEFAULTS.defaultPlanCode) {
    logger.warn(
      {
        event: "organization.saved_defaults_override",
        orgId,
        savedPlanCode: defaults.defaultPlanCode,
        shippedPlanCode: DEFAULT_NEW_ORG_DEFAULTS.defaultPlanCode,
        trialDays: defaults.trialDays,
      },
      "new organization follows a saved org.defaults row that disagrees with the shipped default"
    )
  }
  const [plan] = await tx
    .select({ id: plans.id })
    .from(plans)
    .where(eq(plans.code, defaults.defaultPlanCode))
  if (!plan) return false
  const started = await startSubscription(tx, {
    orgId,
    planId: plan.id,
    trialDays: defaults.trialDays,
    requireTrial: defaults.trialDays > 0,
    reason: "organization_created",
  })
  if (started.ok) return true

  // The configured plan carries a trial and this owner cannot have one (Q11: they already used it).
  // Starting nothing was the safe answer while the shipped default was a free plan with no trial,
  // because "nothing" and "Free" were the same product. Since #1919 the default is a paid plan with a
  // trial, so "nothing" means an organization with no subscription - and, since #1736, no plan
  // modules at all: an empty product rather than a downgraded one. Fall back to the plan a lapsed
  // organization lands on instead, with no trial, which is what the pre-#1919 behaviour produced for
  // this case and what the no-free-Pro rule is actually protecting.
  if (started.code !== "TRIAL_NOT_ELIGIBLE") return false
  const [fallback] = await tx
    .select({ id: plans.id })
    .from(plans)
    .where(eq(plans.code, FALLBACK_PLAN_CODE))
  if (!fallback) return false
  const downgraded = await startSubscription(tx, {
    orgId,
    planId: fallback.id,
    trialDays: 0,
    reason: "organization_created_trial_ineligible",
  })
  logger.warn(
    {
      event: "organization.trial_ineligible_fallback",
      orgId,
      configuredPlanCode: defaults.defaultPlanCode,
      fallbackPlanCode: FALLBACK_PLAN_CODE,
      started: downgraded.ok,
    },
    "new organization could not take the configured trial; it starts on the fallback plan instead"
  )
  return downgraded.ok
}

/**
 * The organization's first business-application assignment (#1089's third Done-when clause, #1526,
 * #1785).
 *
 * The admin's saved mode wins: when one is configured, the organization gets the application and
 * published version that carry it. When nothing is configured - the shipped state, and the state of
 * every database where the platform admin screen was never opened - the organization gets the
 * shipped default application instead of nothing, so a brand-new organization comes up with a mode
 * and a switcher rather than an empty shell (#1785).
 *
 * **An assignment decides what appears, never what is entitled** (owner's rule, 5 Dec 2026). This
 * writes no entitlement row and grants no module; the plan resolved above is the only thing that
 * grants, and this is what the plan's modes are drawn from.
 *
 * It is idempotent: `assignFirstOrganizationApplication` returns the existing row for the same
 * (organization, application) rather than inserting a second one, so a repeated creation pass or a
 * backfill that got there first cannot double-assign.
 *
 * A mode or application that no published version carries is skipped rather than failing the
 * creation: a misconfigured default must not stop people signing up, and the missing assignment is
 * visible in the organization's own assignments list. Same shape as `startDefaultSubscription`,
 * which returns false on the same conditions.
 *
 * The skip is not silent (#1854). An organization created on a stack where General Business was
 * never published came up with no assignment and no mode switcher, and nothing anywhere said why:
 * the only evidence was an absent row. So a default that was named - shipped or configured - and
 * did not resolve logs a structured warning naming the organization, the key/mode and the refusal
 * reason, while creation still succeeds. An admin who explicitly saved no mode and no application
 * chose that state, so it logs nothing.
 */
const assignDefaultAppMode = async (tx: Tx, orgId: string) => {
  const defaults = await loadNewOrgDefaults(tx)
  // The admin's saved mode wins. Only when nobody has saved one does the shipped default apply,
  // and it names an application rather than a mode: the application's own composition decides which
  // modes it carries and which is the default, so a new organization follows its stable identity.
  const target = defaults.defaultAppMode
    ? await publishedApplicationForMode(tx, defaults.defaultAppMode)
    : defaults.defaultApplicationKey
      ? await publishedApplicationForKey(tx, defaults.defaultApplicationKey)
      : null
  if (!target) return false
  if (!target.ok) {
    logger.warn(
      {
        event: "organization.default_application_unresolved",
        orgId,
        defaultAppMode: defaults.defaultAppMode,
        defaultApplicationKey: defaults.defaultApplicationKey,
        reason: target.reason,
      },
      "new organization got no default application assignment: the shipped/configured default did not resolve"
    )
    return false
  }
  if (!(await lockOrganization(tx, orgId))) {
    logger.warn(
      {
        event: "organization.default_application_unresolved",
        orgId,
        defaultAppMode: defaults.defaultAppMode,
        defaultApplicationKey: defaults.defaultApplicationKey,
        reason: "ORGANIZATION_LOCK_FAILED",
      },
      "new organization got no default application assignment: the organization row could not be locked"
    )
    return false
  }
  await assignFirstOrganizationApplication(tx, {
    organizationId: orgId,
    applicationId: target.value.applicationId,
    versionId: target.value.versionId,
  })
  // The type comes with the application, in the same transaction and off the same decision (#1772):
  // an organisation that holds an application but no type is the inconsistent state the type-change
  // refusal exists to prevent, so creation must not be able to produce it. A type that is still null
  // on the application (an admin has not classified it yet) leaves the organisation null too -
  // unclassified is honest, and the type grants nothing.
  await adoptApplicationType(tx, orgId, target.value.appTypeId)
  if (!target.value.appTypeId) {
    // The assignment landed but its type did not (#1965): the application itself is unclassified,
    // so the organisation honestly stays null - but not silently. Without this warning the only
    // evidence is an absent column value, indistinguishable from a creation path that never tried
    // to adopt a type. Same shape as the unresolved-default warning above (#1854); creation still
    // succeeds, and classifying the application (seed or platform admin) is the cure.
    logger.warn(
      {
        event: "organization.default_application_untyped",
        orgId,
        applicationId: target.value.applicationId,
        defaultAppMode: defaults.defaultAppMode,
        defaultApplicationKey: defaults.defaultApplicationKey,
      },
      "new organization assigned an unclassified default application: organizations.app_type_id stays null until the application is classified"
    )
  }
  return true
}

/**
 * Defaults every new organization gets: inventory defaults, its chart of accounts and default
 * account mappings, its subscription on the configured plan, its first entitlement snapshot
 * (R8: an organization always has one), then the business application its configured default
 * mode names.
 *
 * The chart belongs here, not in a backfill script: without it every posting document fails on a
 * missing account mapping, and a purchase receipt - the only way to a vendor bill - fails with it
 * (#1552). Creation is the one moment the organization is known to be empty, and the whole thing
 * runs inside the creation transaction, so an organization that cannot post is never created
 * rather than created and stuck.
 */
/**
 * Thrown inside the creation transaction when a default the organization cannot
 * function without fails to seed, so the whole creation rolls back. The create
 * catch turns it into the named ORGANIZATION_INITIALIZATION_FAILED result
 * (#1593); a plain Error here surfaced as a bare 500 with no machine-readable
 * code, which the accounting SPEC already promised would not happen.
 */
export class OrganizationInitializationError extends Error {
  readonly code = Err.ORGANIZATION_INITIALIZATION_FAILED
}

const seedOrganizationDefaults = async (tx: Tx, orgId: string) => {
  await seedInventoryDefaults(tx, orgId)
  // #658 B1: every organization starts with its MAIN branch, in the same transaction.
  await seedOperationalBranchDefaults(tx, orgId)
  await seedUnitConversionDefaults(tx, orgId)
  const chart = await accountingService.initializeChartOfAccounts(orgId, tx)
  if (!chart.success) {
    throw new OrganizationInitializationError(
      `ACCOUNTING_CHART_NOT_INITIALIZED: ${chart.error} ${chart.msg}`
    )
  }
  const subscribed = await startDefaultSubscription(tx, orgId)
  if (!subscribed) {
    await recomputeEntitlements(tx, orgId, { cause: "organization_created" })
  }
  await assignDefaultAppMode(tx, orgId)
}

/* ---------- service ---------- */

export const createOrganizationService = ({
  repo,
  permissions,
  cache,
  activityLog,
  limits,
  seedDefaults = seedOrganizationDefaults,
}: OrganizationServiceDeps) => {
  const can = (
    userId: string,
    action: PermissionKey | readonly [PermissionKey, ...PermissionKey[]],
    resourceId?: string
  ) => permissions.check({ userId }, action, { resourceId })

  const forbidden = () =>
    fail({
      error: Err.ORGANIZATION_FORBIDDEN,
      msg: "You are not allowed to perform this action",
    })
  const notFound = () =>
    fail({ error: Err.ORGANIZATION_NOT_FOUND, msg: "Organization not found" })
  const nameTaken = () =>
    fail({
      error: Err.ORGANIZATION_NAME_TAKEN,
      msg: "You already have an organization with this name",
    })

  return {
    async create(actorId: string, input: CreateOrganizationInput) {
      const { ownerUsername, ...fields } = input
      const data = { ...fields, name: fields.name.trim() }

      if (RESERVED_CODES.has(data.code)) {
        return fail({
          error: Err.ORGANIZATION_CODE_RESERVED,
          msg: "This organization code is reserved",
        })
      }

      const max = await limits.maxOwnedPerUser(actorId)

      try {
        return await repo.transaction(async (tx) => {
          // Serialise concurrent creates by the same owner, so the limit and the
          // name check below cannot both pass for two parallel requests.
          await repo.lockOwner({ ownerId: actorId, tx })

          if ((await repo.countOwned({ ownerId: actorId, tx })) >= max) {
            return fail({
              error: Err.ORGANIZATION_LIMIT_REACHED,
              msg: `You can own at most ${max} organizations`,
            })
          }
          if (
            await repo.existsOwnedByName({
              ownerId: actorId,
              name: data.name,
              tx,
            })
          ) {
            return nameTaken()
          }

          const org = await repo.createWithOwner({
            data,
            ownerId: actorId,
            ownerUsername,
            tx,
          })
          if (seedDefaults) {
            await seedDefaults(tx, org.id)
          }
          await activityLog.log(
            {
              action: ActivityLogAction.ORGANIZATION_CREATED,
              actorId,
              orgId: org.id,
              resourceId: org.id,
              metadata: { code: org.code, name: org.name },
            },
            { tx }
          )
          return ok({
            data: toOrganizationDto(org),
            msg: "Organization created successfully",
          })
        })
      } catch (err) {
        // The unique index on `code` is the source of truth for code races.
        if (isUniqueViolation(err, "ux_org_code")) {
          return fail({
            error: Err.ORGANIZATION_CODE_TAKEN,
            msg: "This organization code is already taken",
          })
        }
        // A missing geo reference row (unseeded currencies/countries/timezones) is a
        // 422 naming the field, not a bare 500 (#1455).
        const referenceField = referenceMissingField(err)
        if (referenceField) {
          return fail({
            error: Err.ORGANIZATION_REFERENCE_MISSING,
            msg: `The ${referenceField} reference does not exist; the reference data may not be seeded in this environment`,
          })
        }
        // A default that failed to seed rolled the creation back; name it
        // instead of surfacing a bare 500 (#1593).
        if (err instanceof OrganizationInitializationError) {
          return fail({
            error: Err.ORGANIZATION_INITIALIZATION_FAILED,
            msg: "The organization could not be initialized, so it was not created",
          })
        }
        throw err
      }
    },

    async update(actorId: string, id: string, input: UpdateOrganizationInput) {
      if (!(await can(actorId, "update:organization", id))) return forbidden()

      const name = input.name?.trim()

      let result
      try {
        result = await repo.transaction(async (tx) => {
        const current = await repo.findById({ id, tx })
        if (!current) return notFound()

        // Only a real rename needs the lock + uniqueness check (case-only changes are fine).
        if (
          name !== undefined &&
          name.toLowerCase() !== current.name.toLowerCase()
        ) {
          await repo.lockOwner({ ownerId: current.ownerId, tx })
          if (
            await repo.existsOwnedByName({
              ownerId: current.ownerId,
              name,
              excludeId: id,
              tx,
            })
          ) {
            return nameTaken()
          }
        }

        const updated = await repo.update({
          id,
          data: { ...input, ...(name !== undefined && { name }) },
          tx,
        })
        if (!updated) return notFound()

        await activityLog.log(
          {
            action: ActivityLogAction.ORGANIZATION_UPDATED,
            actorId,
            orgId: id,
            resourceId: id,
            metadata: { fields: Object.keys(input) },
          },
          { tx }
        )
          return ok({
            data: toOrganizationDto(updated),
            msg: "Organization updated successfully",
          })
        })
      } catch (err) {
        // Same reference-table guard as create (#1455): a currency/country/timezone
        // value with no seeded reference row is a 422 naming the field, not a 500.
        const referenceField = referenceMissingField(err)
        if (referenceField) {
          return fail({
            error: Err.ORGANIZATION_REFERENCE_MISSING,
            msg: `The ${referenceField} reference does not exist; the reference data may not be seeded in this environment`,
          })
        }
        throw err
      }

      await cache.del(cacheKey(id)) // after commit; harmless when the update failed
      return result
    },

    /** Soft delete (status 'closed'); rows are never hard-deleted. */
    async delete(actorId: string, id: string) {
      if (!(await can(actorId, "delete:organization", id))) return forbidden()

      const result = await repo.transaction(async (tx) => {
        const deleted = await repo.softDelete({ id, tx })
        if (!deleted) return notFound()

        await activityLog.log(
          {
            action: ActivityLogAction.ORGANIZATION_DELETED,
            actorId,
            orgId: id,
            resourceId: id,
          },
          { tx }
        )
        return ok({ data: { id }, msg: "Organization deleted successfully" })
      })

      await cache.del(cacheKey(id))
      return result
    },

    /** Read-through cache. Permission is checked first, so a cache hit never bypasses it. */
    async getById(actorId: string, id: string) {
      if (!(await can(actorId, "read:organization", id))) return forbidden()

      const cached = await cache.get<OrganizationDto>(cacheKey(id))
      if (cached) {
        return ok({ data: cached, msg: "Organization retrieved successfully" })
      }

      const org = await repo.findById({ id })
      if (!org) return notFound()

      const dto = toOrganizationDto(org)
      await cache.set(cacheKey(id), dto, CACHE_TTL_SECONDS)
      return ok({ data: dto, msg: "Organization retrieved successfully" })
    },

    /*
     * The three methods below only ever see organizations the caller is an active member
     * of (enforced in the repository query), so membership is the authorization:
     * no extra permission check.
     */

    /** Tables / admin lists: page + pageSize with a total. */
    async getOffsetPaginationList(
      userId: string,
      query: OrganizationListQuery & { page?: number; pageSize?: number } = {}
    ) {
      const pageSize = clamp(
        query.pageSize ?? DEFAULT_PAGE_SIZE,
        1,
        MAX_PAGE_SIZE
      )
      const page = Math.max(query.page ?? 1, 1)

      const { items, total } = await repo.listPage({
        filter: { userId, search: query.search, status: query.status },
        limit: pageSize,
        offset: (page - 1) * pageSize,
      })

      return ok({
        data: {
          items: items.map(toOrganizationDto),
          page,
          pageSize,
          total,
          totalPages: Math.ceil(total / pageSize),
        },
        msg: "Organizations retrieved successfully",
      })
    },

    /** Selects / dropdowns: `{ id, label }` items and a `nextCursor` (null on the last page). */
    async getCursorPaginationList(
      userId: string,
      query: OrganizationListQuery & { cursor?: string; limit?: number } = {}
    ) {
      const limit = clamp(query.limit ?? DEFAULT_PAGE_SIZE, 1, MAX_PAGE_SIZE)

      // Fetch one extra row to know whether another page exists.
      const rows = await repo.listOptions({
        filter: { userId, search: query.search, status: query.status },
        limit: limit + 1,
        cursor: query.cursor,
      })
      const hasMore = rows.length > limit
      const page = hasMore ? rows.slice(0, limit) : rows

      return ok({
        data: {
          items: page.map((r) => ({ id: r.id, label: r.name })),
          nextCursor: hasMore ? page[page.length - 1]!.id : null,
        },
        msg: "Organizations retrieved successfully",
      })
    },

    async count(userId: string, query: OrganizationListQuery = {}) {
      const count = await repo.count({
        filter: { userId, search: query.search, status: query.status },
      })
      return ok({ data: { count }, msg: "Organizations counted successfully" })
    },
  }
}
