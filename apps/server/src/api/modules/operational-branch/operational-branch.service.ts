import {
  type ActivityLogAction,
  type PermissionKey,
  OPERATIONAL_BRANCH_AUDIT_EVENTS,
  OPERATIONAL_BRANCH_RESERVED_CODES,
  OPERATIONAL_BRANCH_STATUS_ACTIVE,
  OPERATIONAL_BRANCH_STATUS_INACTIVE,
  OperationalBranchErrorCode as E,
  RoleErrorCode,
} from "@avuny/contracts"
import { fail, ok, type Result } from "@avuny/utils"
import { toOperationalBranchDto, toOperationalBranchOptionDto } from "./operational-branch.mapper.js"
import { OPERATIONAL_BRANCH_PERMISSIONS as P } from "./operational-branch.permissions.js"
import type {
  Code,
  CreateOperationalBranchInput,
  DeleteOperationalBranchResult,
  OperationalBranchBlockersDto,
  OperationalBranchDto,
  OperationalBranchListQuery,
  OperationalBranchListResponse,
  OperationalBranchOptionsQuery,
  OperationalBranchPatch,
  OperationalBranchServiceDeps,
  OptionListResponse,
  UpdateOperationalBranchInput,
} from "./operational-branch.types.js"

/** A transaction callback returns either its value or a typed failure; the service maps it to a Result. */
type Outcome<T> = { ok: true; value: T } | { ok: false; error: Code; msg: string }
const stop = (error: Code, msg: string) => ({ ok: false as const, error, msg })

const isReserved = (code: string) => (OPERATIONAL_BRANCH_RESERVED_CODES as readonly string[]).includes(code)

export function createOperationalBranchService(deps: OperationalBranchServiceDeps) {
  const repo = deps.repository
  const permissions = deps.permissions
  const usage = deps.usage

  const can = (actorId: string, action: PermissionKey, orgId: string) =>
    permissions.check({ userId: actorId }, action, { resourceId: orgId, orgId })

  const forbidden = () =>
    fail({
      error: RoleErrorCode.ROLE_PERMISSION_DENIED,
      msg: "You do not have permission to perform this action",
    })

  // Audit rows are written only after the transaction committed.
  const audit = (
    orgId: string,
    actorId: string,
    action: ActivityLogAction,
    resourceId: string,
    metadata?: Record<string, unknown>
  ) => deps.activityLog.record({ orgId, actorId, action, resourceId, metadata })

  const toFailure = (o: { error: Code; msg: string }) => fail({ error: o.error, msg: o.msg })

  return {
    /**
     * Creates a branch.
     * Business logic:
     *  - requires create:operational-branch.
     *  - MAIN belongs to the branch the system creates for every organization, so a user cannot take
     *    that code.
     *  - the first branch of an organization becomes its default automatically, so a one-branch
     *    organization never has to configure anything.
     *  - a later create may not claim the default (`OPERATIONAL_BRANCH_DEFAULT_TAKEN`): moving the
     *    flag is set-default's job, which keeps exactly one default per organization.
     *  - the code is unique per organization, case-insensitively, enforced by a named unique index.
     *  - if two "first" branches race for the default flag, the loser retries once as non-default.
     */
    async create(
      actorId: string,
      orgId: string,
      input: CreateOperationalBranchInput
    ): Promise<Result<OperationalBranchDto, Code>> {
      if (!(await can(actorId, P.CREATE, orgId))) return forbidden()
      if (isReserved(input.code)) {
        return fail({ error: E.OPERATIONAL_BRANCH_CODE_RESERVED, msg: "This code is reserved" })
      }

      let outcome: Outcome<OperationalBranchDto> | null = null
      for (let attempt = 0; attempt < 2 && !outcome; attempt++) {
        const forceNonDefault = attempt > 0
        const result = await repo.transaction(async (tx): Promise<Outcome<OperationalBranchDto> | "retry"> => {
          const existingDefault = await repo.findDefault(orgId, tx)
          if (input.isDefault && existingDefault) {
            return stop(E.OPERATIONAL_BRANCH_DEFAULT_TAKEN, "Another branch is already the default")
          }
          const isDefault = !forceNonDefault && !existingDefault
          const inserted = await repo.insert(
            orgId,
            {
              code: input.code,
              nameEn: input.nameEn,
              nameAr: input.nameAr,
              type: input.type,
              status: OPERATIONAL_BRANCH_STATUS_ACTIVE,
              isDefault,
              addressLine: input.addressLine ?? null,
              city: input.city ?? null,
              region: input.region ?? null,
              postalCode: input.postalCode ?? null,
              countryCode: input.countryCode ?? null,
              contactName: input.contactName ?? null,
              contactPhone: input.contactPhone ?? null,
              contactEmail: input.contactEmail ?? null,
            },
            tx
          )
          if (!inserted.ok) {
            if (inserted.reason === "default_taken") {
              if (input.isDefault) {
                return stop(E.OPERATIONAL_BRANCH_DEFAULT_TAKEN, "Another branch is already the default")
              }
              return "retry"
            }
            return stop(E.OPERATIONAL_BRANCH_CODE_TAKEN, "A branch with this code already exists")
          }
          return { ok: true, value: toOperationalBranchDto(inserted.row) }
        })
        if (result !== "retry") outcome = result
      }
      if (!outcome) {
        return fail({ error: E.OPERATIONAL_BRANCH_CODE_TAKEN, msg: "Could not create the branch" })
      }
      if (!outcome.ok) return toFailure(outcome)

      await audit(orgId, actorId, OPERATIONAL_BRANCH_AUDIT_EVENTS.CREATED, outcome.value.id, {
        code: outcome.value.code,
        type: outcome.value.type,
        isDefault: outcome.value.isDefault,
      })
      return ok({ data: outcome.value, msg: "Branch created successfully" })
    },

    /**
     * Lists branches for the data table.
     * Business logic: requires read:operational-branch; offset pagination with total; optional search
     * on code and both names; optional status filter; always scoped to the organization; the default
     * branch is listed first.
     */
    async list(
      actorId: string,
      orgId: string,
      query: OperationalBranchListQuery
    ): Promise<Result<OperationalBranchListResponse, Code>> {
      if (!(await can(actorId, P.READ, orgId))) return forbidden()
      const { rows, total } = await repo.list(orgId, {
        status: query.status,
        search: query.search || undefined,
        page: query.page,
        pageSize: query.pageSize,
      })
      return ok({
        data: { items: rows.map(toOperationalBranchDto), page: query.page, pageSize: query.pageSize, total },
        msg: "Branches retrieved successfully",
      })
    },

    /**
     * Options for the branch picker.
     * Business logic: requires read:operational-branch; active branches only, default first then name.
     * B1 carries no scope filter; B3 adds member scope here, which is why the route says so.
     */
    async listOptions(
      actorId: string,
      orgId: string,
      query: OperationalBranchOptionsQuery
    ): Promise<Result<OptionListResponse, Code>> {
      if (!(await can(actorId, P.READ, orgId))) return forbidden()
      const rows = await repo.listOptions(orgId, { search: query.search, limit: query.limit })
      return ok({
        data: { items: rows.map(toOperationalBranchOptionDto), nextCursor: null },
        msg: "Branch options retrieved successfully",
      })
    },

    /**
     * Reads one branch.
     * Business logic: requires read:operational-branch; a branch of another organization behaves as
     * not found, so an id from a different tenant reveals nothing.
     */
    async get(actorId: string, orgId: string, id: string): Promise<Result<OperationalBranchDto, Code>> {
      if (!(await can(actorId, P.READ, orgId))) return forbidden()
      const row = await repo.find(orgId, id)
      if (!row) return fail({ error: E.OPERATIONAL_BRANCH_NOT_FOUND, msg: "Branch not found" })
      return ok({ data: toOperationalBranchDto(row), msg: "Branch retrieved successfully" })
    },

    /**
     * Updates the editable fields. `null` clears an optional one.
     * Business logic:
     *  - requires update:operational-branch.
     *  - the code of the branch the system creates cannot change, and no branch may take a reserved
     *    code.
     *  - a code change is refused once anything references the branch (`OPERATIONAL_BRANCH_CODE_LOCKED`).
     *    B1 registers no usage provider because nothing references a branch yet; B2 and B7 do, and this
     *    rule starts biting without a change here.
     *  - the row is locked while it is read and written, so concurrent edits serialize.
     */
    async update(
      actorId: string,
      orgId: string,
      id: string,
      input: UpdateOperationalBranchInput
    ): Promise<Result<OperationalBranchDto, Code>> {
      if (!(await can(actorId, P.UPDATE, orgId))) return forbidden()
      if (input.code !== undefined && isReserved(input.code)) {
        return fail({ error: E.OPERATIONAL_BRANCH_CODE_RESERVED, msg: "This code is reserved" })
      }

      const outcome = await repo.transaction(async (tx): Promise<Outcome<OperationalBranchDto>> => {
        const current = await repo.find(orgId, id, tx, { forUpdate: true })
        if (!current) return stop(E.OPERATIONAL_BRANCH_NOT_FOUND, "Branch not found")

        if (input.code !== undefined && input.code !== current.code) {
          if (isReserved(current.code)) {
            return stop(E.OPERATIONAL_BRANCH_CODE_RESERVED, "The code of the branch the system creates cannot change")
          }
          if (await usage.isReferenced(orgId, id, tx)) {
            return stop(E.OPERATIONAL_BRANCH_CODE_LOCKED, "The code cannot change once the branch is used")
          }
        }

        const patch: OperationalBranchPatch = {}
        for (const key of [
          "code",
          "nameEn",
          "nameAr",
          "type",
          "addressLine",
          "city",
          "region",
          "postalCode",
          "countryCode",
          "contactName",
          "contactPhone",
          "contactEmail",
        ] as const) {
          if (input[key] !== undefined) patch[key] = input[key] as never
        }
        const updated = await repo.update(orgId, id, patch, tx)
        if (!updated.ok) return stop(E.OPERATIONAL_BRANCH_CODE_TAKEN, "A branch with this code already exists")
        return { ok: true, value: toOperationalBranchDto(updated.row) }
      })
      if (!outcome.ok) return toFailure(outcome)

      await audit(orgId, actorId, OPERATIONAL_BRANCH_AUDIT_EVENTS.UPDATED, id, {
        changedFields: Object.keys(input).filter((k) => input[k as keyof UpdateOperationalBranchInput] !== undefined),
      })
      return ok({ data: outcome.value, msg: "Branch updated successfully" })
    },

    /**
     * Deactivates a branch.
     * Business logic:
     *  - requires deactivate:operational-branch.
     *  - the registered blocker checks decide: the default branch cannot be deactivated (move the
     *    default first), and any other registered dependency blocks with `DEPENDENCY_ACTIVE`.
     *  - an already inactive branch is a conflict.
     *  - the row is kept: history stays readable, and reactivation is one call.
     */
    async deactivate(actorId: string, orgId: string, id: string): Promise<Result<OperationalBranchDto, Code>> {
      if (!(await can(actorId, P.DEACTIVATE, orgId))) return forbidden()

      const outcome = await repo.transaction(async (tx): Promise<Outcome<OperationalBranchDto>> => {
        const current = await repo.find(orgId, id, tx, { forUpdate: true })
        if (!current) return stop(E.OPERATIONAL_BRANCH_NOT_FOUND, "Branch not found")
        if (current.status === OPERATIONAL_BRANCH_STATUS_INACTIVE) {
          return stop(E.OPERATIONAL_BRANCH_ALREADY_INACTIVE, "The branch is already inactive")
        }
        const blockers = await deps.blockers.blockers(current, tx)
        if (blockers.some((b) => b.kind === "default_branch")) {
          return stop(E.OPERATIONAL_BRANCH_DEFAULT_PROTECTED, "Choose another default branch first")
        }
        if (blockers.length > 0) {
          return stop(
            E.OPERATIONAL_BRANCH_DEPENDENCY_ACTIVE,
            `The branch still has active dependencies: ${blockers.map((b) => b.kind).join(", ")}`
          )
        }
        const updated = await repo.update(orgId, id, { status: OPERATIONAL_BRANCH_STATUS_INACTIVE }, tx)
        if (!updated.ok) return stop(E.OPERATIONAL_BRANCH_ALREADY_INACTIVE, "Could not deactivate the branch")
        return { ok: true, value: toOperationalBranchDto(updated.row) }
      })
      if (!outcome.ok) return toFailure(outcome)

      await audit(orgId, actorId, OPERATIONAL_BRANCH_AUDIT_EVENTS.DEACTIVATED, id)
      return ok({ data: outcome.value, msg: "Branch deactivated successfully" })
    },

    /**
     * Reactivates a branch.
     * Business logic: authorized by update:operational-branch (B1-PLAN section 5.1); reactivating an
     * active branch is a conflict. It does not become the default again; that is an explicit choice.
     */
    async reactivate(actorId: string, orgId: string, id: string): Promise<Result<OperationalBranchDto, Code>> {
      if (!(await can(actorId, P.UPDATE, orgId))) return forbidden()

      const outcome = await repo.transaction(async (tx): Promise<Outcome<OperationalBranchDto>> => {
        const current = await repo.find(orgId, id, tx, { forUpdate: true })
        if (!current) return stop(E.OPERATIONAL_BRANCH_NOT_FOUND, "Branch not found")
        if (current.status === OPERATIONAL_BRANCH_STATUS_ACTIVE) {
          return stop(E.OPERATIONAL_BRANCH_ALREADY_ACTIVE, "The branch is already active")
        }
        const updated = await repo.update(orgId, id, { status: OPERATIONAL_BRANCH_STATUS_ACTIVE }, tx)
        if (!updated.ok) return stop(E.OPERATIONAL_BRANCH_ALREADY_ACTIVE, "Could not reactivate the branch")
        return { ok: true, value: toOperationalBranchDto(updated.row) }
      })
      if (!outcome.ok) return toFailure(outcome)

      await audit(orgId, actorId, OPERATIONAL_BRANCH_AUDIT_EVENTS.REACTIVATED, id)
      return ok({ data: outcome.value, msg: "Branch reactivated successfully" })
    },

    /**
     * Makes a branch the organization default.
     * Business logic:
     *  - requires update:operational-branch (default_changed is a logged-only action in the registry).
     *  - only an active branch is eligible.
     *  - already the default: nothing changes and nothing is logged.
     *  - the old default is cleared first, then the new one set, in one transaction, because the
     *    partial unique index allows only one default per organization.
     */
    async setDefault(actorId: string, orgId: string, id: string): Promise<Result<OperationalBranchDto, Code>> {
      if (!(await can(actorId, P.UPDATE, orgId))) return forbidden()

      const outcome = await repo.transaction(
        async (tx): Promise<Outcome<{ dto: OperationalBranchDto; previousId: string | null; changed: boolean }>> => {
          const current = await repo.find(orgId, id, tx, { forUpdate: true })
          if (!current) return stop(E.OPERATIONAL_BRANCH_NOT_FOUND, "Branch not found")
          if (current.status !== OPERATIONAL_BRANCH_STATUS_ACTIVE) {
            return stop(E.OPERATIONAL_BRANCH_DEFAULT_NOT_ELIGIBLE, "Only an active branch can be the default")
          }
          if (current.isDefault) {
            return { ok: true, value: { dto: toOperationalBranchDto(current), previousId: id, changed: false } }
          }
          const previous = await repo.findDefault(orgId, tx)
          await repo.clearDefault(orgId, tx)
          const updated = await repo.update(orgId, id, { isDefault: true }, tx)
          if (!updated.ok) {
            return stop(E.OPERATIONAL_BRANCH_DEFAULT_NOT_ELIGIBLE, "Could not change the default branch")
          }
          return {
            ok: true,
            value: { dto: toOperationalBranchDto(updated.row), previousId: previous?.id ?? null, changed: true },
          }
        }
      )
      if (!outcome.ok) return toFailure(outcome)

      if (outcome.value.changed) {
        await audit(orgId, actorId, OPERATIONAL_BRANCH_AUDIT_EVENTS.DEFAULT_CHANGED, id, {
          previousDefaultId: outcome.value.previousId,
        })
      }
      return ok({ data: outcome.value.dto, msg: "Default branch changed successfully" })
    },

    /**
     * Hard-deletes a branch that was never used.
     * Business logic:
     *  - requires delete:operational-branch.
     *  - the default branch and the branch the system creates (MAIN) are protected.
     *  - "never used" is answered by the usage registry: B1 has no provider, so nothing references a
     *    branch yet; B2 and B7 add theirs and this rule starts biting without a change here.
     *  - a database foreign key (restrict) is the last line of defence and also maps to "in use".
     *  - anything that was used is deactivated instead, so history stays intact.
     */
    async delete(
      actorId: string,
      orgId: string,
      id: string
    ): Promise<Result<DeleteOperationalBranchResult, Code>> {
      if (!(await can(actorId, P.DELETE, orgId))) return forbidden()

      const outcome = await repo.transaction(async (tx): Promise<Outcome<{ code: string }>> => {
        const current = await repo.find(orgId, id, tx, { forUpdate: true })
        if (!current) return stop(E.OPERATIONAL_BRANCH_NOT_FOUND, "Branch not found")
        if (current.isDefault) {
          return stop(E.OPERATIONAL_BRANCH_DEFAULT_PROTECTED, "Choose another default branch first")
        }
        if (isReserved(current.code)) {
          return stop(E.OPERATIONAL_BRANCH_CODE_RESERVED, "The branch the system creates cannot be deleted")
        }
        if (await usage.isReferenced(orgId, id, tx)) {
          return stop(E.OPERATIONAL_BRANCH_IN_USE, "The branch is used by other records; deactivate it instead")
        }
        const deleted = await repo.delete(orgId, id, tx)
        if (!deleted.ok) {
          return stop(E.OPERATIONAL_BRANCH_IN_USE, "The branch is used by other records; deactivate it instead")
        }
        return { ok: true, value: { code: current.code } }
      })
      if (!outcome.ok) return toFailure(outcome)

      await audit(orgId, actorId, OPERATIONAL_BRANCH_AUDIT_EVENTS.DELETED, id, { code: outcome.value.code })
      return ok({ data: { id }, msg: "Branch deleted successfully" })
    },

    /**
     * The deactivation read for one branch: the same registered checks the deactivate route runs, so
     * the browser never computes blockers itself. `registeredKinds` names the checks that actually
     * ran, so an empty `blockers` list is never read as "this branch has no dependencies".
     * Business logic: requires read:operational-branch.
     */
    async blockers(
      actorId: string,
      orgId: string,
      id: string
    ): Promise<Result<OperationalBranchBlockersDto, Code>> {
      if (!(await can(actorId, P.READ, orgId))) return forbidden()
      const row = await repo.find(orgId, id)
      if (!row) return fail({ error: E.OPERATIONAL_BRANCH_NOT_FOUND, msg: "Branch not found" })
      const blockers = await deps.blockers.blockers(row)
      return ok({
        data: {
          branchId: row.id,
          canDeactivate: row.status === OPERATIONAL_BRANCH_STATUS_ACTIVE && blockers.length === 0,
          registeredKinds: deps.blockers.registeredKinds(),
          blockers,
        },
        msg: "Branch blockers retrieved successfully",
      })
    },
  }
}
