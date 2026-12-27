import type {
  TaxClassKind,
  TaxCodeKind,
  TaxCodeStatus,
  TaxDirection,
  TaxDocumentType,
  TaxRoundingMode,
  TaxReportLine,
  ReturnsWithoutCreditNoteRow,
  TaxJournalTotal,
  TaxErrorCode,
  RoleErrorCode,
  PermissionKey,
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
  deleteCode(orgId: string, id: string, tx?: Tx): Promise<boolean>
  updateCode(
    orgId: string,
    id: string,
    patch: Partial<Pick<NewTaxCode, "nameEn" | "nameAr" | "nameTranslations" | "status" | "sourceRef" | "signedOffBy" | "signedOffAt" | "recoverable">>,
    tx?: Tx
  ): Promise<TaxCode | null>

  listRates(orgId: string, taxCodeId: string, tx?: Tx): Promise<TaxRate[]>
  findEffectiveRate(orgId: string, taxCodeId: string, taxDate: string, tx?: Tx): Promise<TaxRate | null>
  insertRate(orgId: string, values: Omit<NewTaxRate, "orgId" | "id">, tx?: Tx): Promise<TaxRate>
  closeRate(orgId: string, rateId: string, effectiveTo: string, tx?: Tx): Promise<void>

  findGroup(orgId: string, id: string, tx?: Tx): Promise<{ group: TaxGroup; members: TaxGroupMember[] } | null>
  listGroups(orgId: string, tx?: Tx): Promise<TaxGroup[]>
  updateGroup(
    orgId: string,
    id: string,
    patch: Partial<Pick<TaxGroup, "nameEn" | "nameAr" | "nameTranslations" | "status">>,
    tx?: Tx
  ): Promise<TaxGroup | null>
  replaceGroupMembers(
    orgId: string,
    groupId: string,
    members: readonly { taxCodeId: string; position: number; base: "NET" | "NET_PLUS_PREVIOUS" }[],
    tx?: Tx
  ): Promise<TaxGroupMember[]>
  deleteGroup(orgId: string, id: string, tx?: Tx): Promise<boolean>
  insertGroup(
    orgId: string,
    group: { code: string; nameEn: string; nameAr: string; nameTranslations?: Record<string, string>; status: TaxCodeStatus },
    members: readonly { taxCodeId: string; position: number; base: "NET" | "NET_PLUS_PREVIOUS" }[],
    tx?: Tx
  ): Promise<{ ok: true; group: TaxGroup; members: TaxGroupMember[] } | { ok: false; reason: "code_taken" }>

  findClass(orgId: string, id: string, tx?: Tx): Promise<TaxClass | null>
  listClasses(orgId: string, tx?: Tx): Promise<TaxClass[]>
  updateClass(
    orgId: string,
    id: string,
    patch: Partial<Pick<TaxClass, "nameEn" | "nameAr" | "nameTranslations" | "isActive">>,
    tx?: Tx
  ): Promise<TaxClass | null>
  deleteClass(orgId: string, id: string, tx?: Tx): Promise<boolean>
  /** References from rules (item or party class) and party profiles. A class in use is not deleted. */
  countClassRefs(orgId: string, id: string, tx?: Tx): Promise<number>
  insertClass(orgId: string, values: Omit<NewTaxClass, "orgId" | "id">, tx?: Tx): Promise<{ ok: true; row: TaxClass } | { ok: false; reason: "code_taken" }>

  listActiveRules(orgId: string, taxDate: string, tx?: Tx): Promise<TaxRule[]>
  listRules(orgId: string, tx?: Tx): Promise<TaxRule[]>
  /** Classes carried by at least one item or item category (#1816). */
  listItemClassIdsInUse(orgId: string, tx?: Tx): Promise<string[]>
  /** Classes carried by at least one party profile (#1816). */
  listPartyClassIdsInUse(orgId: string, tx?: Tx): Promise<string[]>
  /** Every rate row for the organization, so coverage can tell which codes have one in effect on a date. */
  listAllRates(orgId: string, tx?: Tx): Promise<TaxRate[]>
  updateRule(
    orgId: string,
    id: string,
    patch: Partial<Omit<NewTaxRule, "orgId" | "id">>,
    tx?: Tx
  ): Promise<{ ok: true; row: TaxRule } | { ok: false; reason: "priority_taken" | "not_found" }>
  deleteRule(orgId: string, id: string, tx?: Tx): Promise<boolean>
  insertRule(orgId: string, values: Omit<NewTaxRule, "orgId" | "id">, tx?: Tx): Promise<{ ok: true; row: TaxRule } | { ok: false; reason: "priority_taken" }>

  findPartyProfile(orgId: string, partyId: string, tx?: Tx): Promise<TaxPartyProfile | null>
  findPartyProfileById(orgId: string, id: string, tx?: Tx): Promise<TaxPartyProfile | null>
  listPartyProfiles(orgId: string, tx?: Tx): Promise<TaxPartyProfile[]>
  deletePartyProfile(orgId: string, id: string, tx?: Tx): Promise<boolean>
  upsertPartyProfile(orgId: string, values: Omit<NewTaxPartyProfile, "orgId" | "id">, tx?: Tx): Promise<TaxPartyProfile>

  findPolicy(orgId: string, tx?: Tx): Promise<TaxPolicy | null>
  upsertPolicy(orgId: string, roundingMode: TaxRoundingMode, tx?: Tx): Promise<TaxPolicy>

  insertTaxLines(orgId: string, rows: readonly Omit<NewTaxLine, "orgId" | "id">[], tx: Tx): Promise<{ ok: true } | { ok: false; reason: "snapshot_exists" }>
  listTaxLines(orgId: string, documentType: TaxDocumentType, documentId: string, tx?: Tx): Promise<TaxLine[]>

  /** Snapshot lines of posted documents with a tax date in the period (T7). Oldest first. Aggregates pass no limit so totals are never cut short. */
  listReportLines(orgId: string, from: string, to: string, limit?: number, tx?: Tx): Promise<TaxReportLine[]>
  listPostedReturnsWithoutCreditNote(
    orgId: string,
    from: string,
    to: string,
    limit: number,
    tx?: Tx
  ): Promise<{ count: number; rows: ReturnsWithoutCreditNoteRow[] }>
  /** Net journal amount per tax key over the journal entries of the posted documents in the period (X5). */
  journalTaxTotals(orgId: string, from: string, to: string, tx?: Tx): Promise<TaxJournalTotal[]>
}

/**
 * The permission key a service method checks, e.g. `create:tax-code`. `signoff:tax-code` is a
 * separate permission from any write (T13) and a bot actor never holds it (D-TAX-3).
 */
export type TaxAction = PermissionKey

export interface TaxServiceDeps {
  repository: TaxRepository
  /** Wraps one database transaction. */
  transaction: <T>(fn: (tx: Tx) => Promise<T>) => Promise<T>
  /** Whether the actor holds the permission key inside the organization. Wired to RBAC in deps. */
  authorize: (actorId: string, orgId: string, action: TaxAction) => Promise<boolean>
  activityLog: {
    record(entry: { orgId: string; actorId: string; action: string; resourceId: string; metadata?: Record<string, unknown> }): Promise<unknown>
  }
}
