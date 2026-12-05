import type {
  ActivityLogAction,
  AssemblyCostKind,
  AssemblyCostTypeErrorCode,
  PermissionKey,
  RoleErrorCode,
} from "@avuny/contracts"
import type { AssemblyCostType, NewAssemblyCostType, Tx } from "@avuny/db"

/** A cost type row plus the display fields of its expense account (left join; both null when unset). */
export type AssemblyCostTypeRow = AssemblyCostType & {
  expenseAccountCode: string | null
  expenseAccountName: string | null
}

/** The account fields the service checks before accepting an expense account. */
export interface ExpenseAccountLookup {
  id: string
  type: string
  isActive: boolean
  allowPosting: boolean
}

export type Code = AssemblyCostTypeErrorCode | RoleErrorCode

export interface AssemblyCostTypeListFilter {
  includeInactive: boolean
  kind?: AssemblyCostKind
  search?: string
}

export interface AssemblyCostTypeRepository {
  list(orgId: string, filter: AssemblyCostTypeListFilter, tx?: Tx): Promise<AssemblyCostTypeRow[]>
  findById(orgId: string, id: string, tx?: Tx): Promise<AssemblyCostTypeRow | null>
  /** The ledger account, if it belongs to this organization. The service decides whether it is a usable expense account. */
  findExpenseAccount(orgId: string, accountId: string, tx?: Tx): Promise<ExpenseAccountLookup | null>
  /** Case-insensitive name match in any status (the unique index is case-insensitive too). */
  findByName(orgId: string, name: string, exceptId?: string, tx?: Tx): Promise<AssemblyCostType | null>
  countDefaults(orgId: string, tx?: Tx): Promise<number>
  /** Idempotent: inserts the seeded defaults, ignoring rows that conflict on code or name. */
  insertDefaults(orgId: string, rows: readonly Omit<NewAssemblyCostType, "orgId" | "id">[], tx?: Tx): Promise<void>
  insert(
    orgId: string,
    values: Omit<NewAssemblyCostType, "orgId" | "id">,
    tx?: Tx
  ): Promise<{ ok: true; row: AssemblyCostTypeRow } | { ok: false; reason: "name_taken" }>
  update(
    orgId: string,
    id: string,
    patch: Partial<
      Pick<NewAssemblyCostType, "name" | "kind" | "defaultRateMinor" | "unitLabel" | "notes" | "isActive" | "expenseAccountId">
    >,
    tx?: Tx
  ): Promise<AssemblyCostTypeRow | null>
  deleteById(orgId: string, id: string, tx?: Tx): Promise<void>
}

export interface AssemblyCostTypeServiceDeps {
  repository: AssemblyCostTypeRepository
  permissions: {
    check(
      actor: { userId: string },
      action: PermissionKey,
      scope: { resourceId: string; orgId: string }
    ): Promise<boolean>
  }
  activityLog: {
    record(entry: {
      orgId: string
      actorId: string
      action: ActivityLogAction
      resourceId: string
      metadata?: Record<string, unknown>
    }): Promise<unknown>
  }
}
