import type {
  TaxClassKind,
  TaxCodeKind,
  TaxCodeStatus,
  TaxDirection,
  TaxDocumentType,
  TaxRoundingMode,
  TaxErrorCode,
  RoleErrorCode,
} from "@avuny/contracts"
import type {
  NewTaxClass,
  NewTaxCode,
  NewTaxLine,
  NewTaxPartyProfile,
  NewTaxRate,
  NewTaxRule,
  TaxClass,
  TaxCode,
  TaxGroup,
  TaxGroupMember,
  TaxLine,
  TaxPartyProfile,
  TaxPolicy,
  TaxRate,
  TaxRule,
  Tx,
} from "@avuny/db"

export type Code = TaxErrorCode | RoleErrorCode

export type { TaxClassKind, TaxCodeKind, TaxCodeStatus, TaxDirection, TaxDocumentType, TaxRoundingMode }

/** Storage port. Every method is organization scoped: a row of another organization is never returned. */
export interface TaxRepository {
  listCodes(orgId: string, tx?: Tx): Promise<TaxCode[]>
  findCodeById(orgId: string, id: string, tx?: Tx): Promise<TaxCode | null>
  findCodesByIds(orgId: string, ids: readonly string[], tx?: Tx): Promise<TaxCode[]>
  /** Locks the code row for the rest of the transaction, so two rate writers serialize. */
  lockCode(orgId: string, id: string, tx: Tx): Promise<TaxCode | null>
  insertCode(orgId: string, values: Omit<NewTaxCode, "orgId" | "id">, tx?: Tx): Promise<{ ok: true; row: TaxCode } | { ok: false; reason: "code_taken" }>
  updateCode(
    orgId: string,
    id: string,
    patch: Partial<Pick<NewTaxCode, "nameEn" | "nameAr" | "status" | "sourceRef" | "signedOffBy" | "signedOffAt" | "recoverable">>,
    tx?: Tx
  ): Promise<TaxCode | null>

  listRates(orgId: string, taxCodeId: string, tx?: Tx): Promise<TaxRate[]>
  findEffectiveRate(orgId: string, taxCodeId: string, taxDate: string, tx?: Tx): Promise<TaxRate | null>
  insertRate(orgId: string, values: Omit<NewTaxRate, "orgId" | "id">, tx?: Tx): Promise<TaxRate>
  closeRate(orgId: string, rateId: string, effectiveTo: string, tx?: Tx): Promise<void>

  findGroup(orgId: string, id: string, tx?: Tx): Promise<{ group: TaxGroup; members: TaxGroupMember[] } | null>
  insertGroup(
    orgId: string,
    group: { code: string; nameEn: string; nameAr: string; status: TaxCodeStatus },
    members: readonly { taxCodeId: string; position: number; base: "NET" | "NET_PLUS_PREVIOUS" }[],
    tx?: Tx
  ): Promise<{ ok: true; group: TaxGroup; members: TaxGroupMember[] } | { ok: false; reason: "code_taken" }>

  findClass(orgId: string, id: string, tx?: Tx): Promise<TaxClass | null>
  insertClass(orgId: string, values: Omit<NewTaxClass, "orgId" | "id">, tx?: Tx): Promise<{ ok: true; row: TaxClass } | { ok: false; reason: "code_taken" }>

  listActiveRules(orgId: string, taxDate: string, tx?: Tx): Promise<TaxRule[]>
  insertRule(orgId: string, values: Omit<NewTaxRule, "orgId" | "id">, tx?: Tx): Promise<{ ok: true; row: TaxRule } | { ok: false; reason: "priority_taken" }>

  findPartyProfile(orgId: string, partyId: string, tx?: Tx): Promise<TaxPartyProfile | null>
  upsertPartyProfile(orgId: string, values: Omit<NewTaxPartyProfile, "orgId" | "id">, tx?: Tx): Promise<TaxPartyProfile>

  findPolicy(orgId: string, tx?: Tx): Promise<TaxPolicy | null>
  upsertPolicy(orgId: string, roundingMode: TaxRoundingMode, tx?: Tx): Promise<TaxPolicy>

  insertTaxLines(orgId: string, rows: readonly Omit<NewTaxLine, "orgId" | "id">[], tx: Tx): Promise<{ ok: true } | { ok: false; reason: "snapshot_exists" }>
  listTaxLines(orgId: string, documentType: TaxDocumentType, documentId: string, tx?: Tx): Promise<TaxLine[]>
}

export type TaxAction = "read" | "write" | "signoff"

export interface TaxServiceDeps {
  repository: TaxRepository
  /** Wraps one database transaction. */
  transaction: <T>(fn: (tx: Tx) => Promise<T>) => Promise<T>
  /**
   * Whether the actor may do the action. Wired to the RBAC permissions in the routes phase (T3).
   * `signoff` is a separate permission from `write` (T13) and a bot actor never holds it (D-TAX-3).
   */
  authorize: (actorId: string, orgId: string, action: TaxAction) => Promise<boolean>
  activityLog: {
    record(entry: { orgId: string; actorId: string; action: string; resourceId: string; metadata?: Record<string, unknown> }): Promise<unknown>
  }
}
