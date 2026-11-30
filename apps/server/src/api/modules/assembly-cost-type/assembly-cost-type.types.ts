import type {
  ActivityLogAction,
  AssemblyCostKind,
  AssemblyCostTypeErrorCode,
  PermissionKey,
  RoleErrorCode,
} from "@avuny/contracts"
import type { AssemblyCostType, NewAssemblyCostType, Tx } from "@avuny/db"

export type Code = AssemblyCostTypeErrorCode | RoleErrorCode

export interface AssemblyCostTypeListFilter {
  includeInactive: boolean
  kind?: AssemblyCostKind
  search?: string
}

export interface AssemblyCostTypeRepository {
  list(orgId: string, filter: AssemblyCostTypeListFilter, tx?: Tx): Promise<AssemblyCostType[]>
  findById(orgId: string, id: string, tx?: Tx): Promise<AssemblyCostType | null>
  /** Case-insensitive name match in any status (the unique index is case-insensitive too). */
  findByName(orgId: string, name: string, exceptId?: string, tx?: Tx): Promise<AssemblyCostType | null>
  countDefaults(orgId: string, tx?: Tx): Promise<number>
  /** Idempotent: inserts the seeded defaults, ignoring rows that conflict on code or name. */
  insertDefaults(orgId: string, rows: readonly Omit<NewAssemblyCostType, "orgId" | "id">[], tx?: Tx): Promise<void>
  insert(
    orgId: string,
    values: Omit<NewAssemblyCostType, "orgId" | "id">,
    tx?: Tx
  ): Promise<{ ok: true; row: AssemblyCostType } | { ok: false; reason: "name_taken" }>
  update(
    orgId: string,
    id: string,
    patch: Partial<Pick<NewAssemblyCostType, "name" | "kind" | "defaultRateMinor" | "unitLabel" | "notes" | "isActive">>,
    tx?: Tx
  ): Promise<AssemblyCostType | null>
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
