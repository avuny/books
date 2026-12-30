import {
  TAX_COUNTRY_PACKS,
  EGYPT_RULE_PLACEHOLDER_FROM,
  TAX_STATUTORY_KINDS,
  TaxErrorCode as Err,
  RoleErrorCode,
  calculateTax,
  diagnoseRuleCoverage,
  reverseTaxSnapshot,
  reverseLineTax,
  type TaxBehavior,
  type TaxCalcOutput,
  type TaxComponentInput,
  buildReconciliation,
  buildVatSummary,
  buildWithholdingReport,
  type TaxLinesReport,
  type TaxReconciliationReport,
  type RuleCoverage,
  type TaxRoundingMode,
  type VatSummaryReport,
  type WithholdingReport,
} from "@avuny/contracts"
import type { NewTaxLine, TaxCode, TaxGroup, TaxGroupMember, TaxRate, TaxRule, TaxClass, TaxPartyProfile, TaxPolicy, Tx } from "@avuny/db"
import { fail, ok, type Result } from "@avuny/utils"
import { taxErrorsHttpMap } from "./tax.errors.js"
import {
  TranslationErrorCode,
  planTranslationMerge,
  validateTranslationWrite,
  type TranslationErrorCode as TaxTranslationCode,
} from "@avuny/contracts/translations"
import { TAX_NAME_MAX_LENGTH } from "@avuny/contracts/tax"
import { locales } from "@avuny/i18n"
import { pickEffectiveRate, planRateInsert } from "./tax.rates.js"
import { resolveRule, type RuleContext } from "@avuny/contracts/tax"
import type { Code, TaxAction, TaxCodeKind, TaxCodeStatus, TaxDirection, TaxDocumentType, TaxServiceDeps } from "./tax.types.js"

const failWith = (code: Err) => fail({ error: code, msg: taxErrorsHttpMap[code].responseMessage })
const done = <T,>(data: T) => ok({ data })
const forbidden = () => fail({ error: RoleErrorCode.ROLE_PERMISSION_DENIED, msg: "You do not have permission to perform this action" })

const isStatutory = (kind: TaxCodeKind) => (TAX_STATUTORY_KINDS as readonly string[]).includes(kind)

/**
 * The name write paths can refuse a bad translation map with the shared codes
 * (#2075), so their failure type is wider than the read paths'. Keeping the
 * two apart means a read route's error map stays the tax vocabulary it
 * already documents.
 */
export type TaxWriteCode = Code | TaxTranslationCode

/**
 * Tax name write plan (#2075 dual-write, classes -> groups -> codes).
 * `nameEn` is the canonical base and the map carries the other locales; the
 * legacy `name_ar` column stays written and read until the drop slice.
 * Labels only: no rate, amount, default or derivation is touched here, and no
 * label copy is invented — a seeded or supplied name is carried, not authored.
 *
 * - A supplied map is validated by the shared helper (enabled locales from
 *   `@avuny/i18n`, the tax name's own limit); `en` inside the map means the base.
 * - A legacy `nameAr` and the map's `ar` must agree when both are sent: a
 *   conflict is refused rather than one silently winning.
 * - Whichever surface carries the Arabic name, both stores get it.
 */
type TaxNameWrite =
  | {
      ok: true
      nameEn?: string
      nameAr?: string
      /** Merge patch for the map; empty when no locale changes. */
      translations: Record<string, string>
    }
  | { ok: false; error: TaxTranslationCode; msg: string }

function planTaxNameWrite(input: {
  nameEn?: string
  nameAr?: string
  nameTranslations?: Record<string, string>
}): TaxNameWrite {
  let base = input.nameEn
  let translations: Record<string, string> = {}

  if (input.nameTranslations !== undefined) {
    const validated = validateTranslationWrite(input.nameTranslations, {
      enabledLocales: locales,
      maxLength: TAX_NAME_MAX_LENGTH,
    })
    if (!validated.ok) {
      const issue = validated.issues[0]
      return {
        ok: false,
        error: issue?.code ?? TranslationErrorCode.TRANSLATION_MAP_INVALID,
        msg: issue?.message ?? "The name translations are not valid",
      }
    }
    const plan = planTranslationMerge(validated)
    if (plan.base !== undefined && base !== undefined && plan.base !== base) {
      return {
        ok: false,
        error: TranslationErrorCode.TRANSLATION_VALUE_INVALID,
        msg: "nameEn and nameTranslations.en disagree on the tax name",
      }
    }
    base = plan.base ?? base
    translations = { ...plan.patch }
  }

  if (
    input.nameAr !== undefined &&
    translations.ar !== undefined &&
    input.nameAr !== translations.ar
  ) {
    return {
      ok: false,
      error: TranslationErrorCode.TRANSLATION_VALUE_INVALID,
      msg: "nameAr and nameTranslations.ar disagree on the Arabic name",
    }
  }
  const nameAr = translations.ar ?? input.nameAr
  if (nameAr !== undefined && nameAr.length > 0) {
    translations = { ...translations, ar: nameAr }
  }

  return { ok: true, nameEn: base, nameAr, translations }
}

/**
 * A sign-off reviews the code as a whole: its rate set, the recoverable flag and the source
 * ref (Khaled's review, 3 Dec 2026). A change to any of them clears the sign-off, and a
 * statutory ACTIVE code drops back to DRAFT until a person signs the new state (D-TAX-3).
 */
function clearSignOffPatch(code: TaxCode): { signedOffBy: null; signedOffAt: null; status?: "DRAFT" } {
  const patch: { signedOffBy: null; signedOffAt: null; status?: "DRAFT" } = { signedOffBy: null, signedOffAt: null }
  if (isStatutory(code.kind as TaxCodeKind) && code.status === "ACTIVE") patch.status = "DRAFT"
  return patch
}

export type CreateTaxCodeInput = {
  code: string
  nameEn: string
  nameAr: string
  nameTranslations?: Record<string, string>
  kind: TaxCodeKind
  direction: TaxDirection
  behavior: TaxCode["behavior"]
  withholdingBase?: "NET" | "GROSS" | null
  recoverable?: boolean
  sourceRef?: string | null
}

export type CreateTaxRateInput = { taxCodeId: string; rateBps: number; effectiveFrom: string; effectiveTo?: string | null; note?: string | null }

export type TaxCalcLineInput = { lineId: string; amountMinor: bigint; taxCodeId?: string; taxGroupId?: string }

export type TaxCalculateRequest = {
  taxDate: string
  direction: TaxDirection
  lines: readonly TaxCalcLineInput[]
  roundingMode?: TaxRoundingMode
}

/** One snapshot row per line component. Written by the owning document in its own transaction (T12). */
export type TaxSnapshotRow = Omit<NewTaxLine, "orgId" | "id" | "documentType" | "documentId" | "postedJournalId">

export type TaxCalculation = { output: TaxCalcOutput; snapshot: TaxSnapshotRow[]; roundingMode: TaxRoundingMode }

/** The only entry other modules use (SPEC section 7). One call per document. */
export interface TaxCalculationPort {
  calculate(orgId: string, request: TaxCalculateRequest, tx?: Tx): Promise<Result<TaxCalculation, Code>>
}

export function createTaxService(deps: TaxServiceDeps) {
  const repo = deps.repository
  const can = (actorId: string, orgId: string, action: TaxAction) => deps.authorize(actorId, orgId, action)
  const audit = (orgId: string, actorId: string, action: string, resourceId: string, metadata?: Record<string, unknown>) =>
    deps.activityLog.record({ orgId, actorId, action, resourceId, metadata })

  /* ---------- codes ---------- */

  async function createCode(actorId: string, orgId: string, input: CreateTaxCodeInput): Promise<Result<TaxCode, TaxWriteCode>> {
    if (!(await can(actorId, orgId, "create:tax-code"))) return forbidden()
    const nameWrite = planTaxNameWrite({
      nameEn: input.nameEn.trim(),
      nameAr: input.nameAr.trim(),
      nameTranslations: input.nameTranslations,
    })
    if (!nameWrite.ok) return fail({ error: nameWrite.error, msg: nameWrite.msg })
    const r = await repo.insertCode(orgId, {
      code: input.code.trim(),
      nameEn: (nameWrite.nameEn ?? input.nameEn).trim(),
      nameAr: (nameWrite.nameAr ?? input.nameAr).trim(),
      nameTranslations: nameWrite.translations,
      kind: input.kind,
      direction: input.direction,
      behavior: input.behavior,
      withholdingBase: input.behavior === "WITHHELD" ? (input.withholdingBase ?? "NET") : null,
      recoverable: input.recoverable ?? true,
      status: "DRAFT",
      sourceRef: input.sourceRef ?? null,
    })
    if (!r.ok) return failWith(Err.TAX_CODE_TAKEN)
    await audit(orgId, actorId, "tax_code.created", r.row.id, { after: { code: r.row.code, kind: r.row.kind, status: r.row.status } })
    return done(r.row)
  }

  /** Records a person's sign-off. Needs the separate sign-off permission, never granted to a bot (T13, D-TAX-3). */
  async function signOffCode(actorId: string, orgId: string, taxCodeId: string): Promise<Result<TaxCode, Code>> {
    if (!(await can(actorId, orgId, "signoff:tax-code"))) return forbidden()
    const code = await repo.findCodeById(orgId, taxCodeId)
    if (!code) return failWith(Err.TAX_CODE_NOT_FOUND)
    const row = await repo.updateCode(orgId, taxCodeId, { signedOffBy: actorId, signedOffAt: new Date() })
    if (!row) return failWith(Err.TAX_CODE_NOT_FOUND)
    await audit(orgId, actorId, "tax_code.signed_off", taxCodeId, { before: { signedOffBy: code.signedOffBy }, after: { signedOffBy: actorId } })
    return done(row)
  }

  /** DRAFT or INACTIVE to ACTIVE. A statutory kind needs a recorded sign-off first (SPEC section 6). */
  async function activateCode(actorId: string, orgId: string, taxCodeId: string): Promise<Result<TaxCode, Code>> {
    if (!(await can(actorId, orgId, "update:tax-code"))) return forbidden()
    const code = await repo.findCodeById(orgId, taxCodeId)
    if (!code) return failWith(Err.TAX_CODE_NOT_FOUND)
    if (isStatutory(code.kind as TaxCodeKind) && (!code.signedOffBy || !code.signedOffAt)) return failWith(Err.TAX_SIGNOFF_REQUIRED)
    const row = await repo.updateCode(orgId, taxCodeId, { status: "ACTIVE" })
    if (!row) return failWith(Err.TAX_CODE_NOT_FOUND)
    await audit(orgId, actorId, "tax_code.activated", taxCodeId, { before: { status: code.status }, after: { status: "ACTIVE" } })
    return done(row)
  }

  /** Hides the code from new documents. Existing documents keep it (T15). */
  async function deactivateCode(actorId: string, orgId: string, taxCodeId: string): Promise<Result<TaxCode, Code>> {
    if (!(await can(actorId, orgId, "update:tax-code"))) return forbidden()
    const code = await repo.findCodeById(orgId, taxCodeId)
    if (!code) return failWith(Err.TAX_CODE_NOT_FOUND)
    const row = await repo.updateCode(orgId, taxCodeId, { status: "INACTIVE" })
    if (!row) return failWith(Err.TAX_CODE_NOT_FOUND)
    await audit(orgId, actorId, "tax_code.deactivated", taxCodeId, { before: { status: code.status }, after: { status: "INACTIVE" } })
    return done(row)
  }

  /** Names, recoverable flag and source reference. Kind, direction and behavior never change. */
  async function updateCode(
    actorId: string,
    orgId: string,
    taxCodeId: string,
    patch: { nameEn?: string; nameAr?: string; nameTranslations?: Record<string, string>; recoverable?: boolean; sourceRef?: string | null }
  ): Promise<Result<TaxCode, TaxWriteCode>> {
    if (!(await can(actorId, orgId, "update:tax-code"))) return forbidden()
    const code = await repo.findCodeById(orgId, taxCodeId)
    if (!code) return failWith(Err.TAX_CODE_NOT_FOUND)
    const nameWrite = planTaxNameWrite({
      nameEn: patch.nameEn?.trim(),
      nameAr: patch.nameAr?.trim(),
      nameTranslations: patch.nameTranslations,
    })
    if (!nameWrite.ok) return fail({ error: nameWrite.error, msg: nameWrite.msg })
    const set: Parameters<TaxServiceDeps["repository"]["updateCode"]>[2] = {}
    if (nameWrite.nameEn !== undefined) set.nameEn = nameWrite.nameEn.trim()
    if (nameWrite.nameAr !== undefined) set.nameAr = nameWrite.nameAr.trim()
    if (Object.keys(nameWrite.translations).length > 0) set.nameTranslations = nameWrite.translations
    if (patch.recoverable !== undefined) set.recoverable = patch.recoverable
    if (patch.sourceRef !== undefined) set.sourceRef = patch.sourceRef
    const sensitive =
      (patch.recoverable !== undefined && patch.recoverable !== code.recoverable) ||
      (patch.sourceRef !== undefined && patch.sourceRef !== (code.sourceRef ?? null))
    const signOffCleared = sensitive && !!code.signedOffBy
    if (signOffCleared) Object.assign(set, clearSignOffPatch(code))
    const row = await repo.updateCode(orgId, taxCodeId, set)
    if (!row) return failWith(Err.TAX_CODE_NOT_FOUND)
    await audit(orgId, actorId, "tax_code.updated", taxCodeId, { before: code, after: row, signOffCleared })
    return done(row)
  }

  /** Draft only, and never once it carries rates (T15: a used code is never deleted). */
  async function deleteCode(actorId: string, orgId: string, taxCodeId: string): Promise<Result<true, Code>> {
    if (!(await can(actorId, orgId, "delete:tax-code"))) return forbidden()
    const code = await repo.findCodeById(orgId, taxCodeId)
    if (!code) return failWith(Err.TAX_CODE_NOT_FOUND)
    if (code.status !== "DRAFT") return failWith(Err.TAX_CODE_NOT_DRAFT)
    const rates = await repo.listRates(orgId, taxCodeId)
    if (rates.length > 0) return failWith(Err.TAX_CODE_NOT_DRAFT)
    await repo.deleteCode(orgId, taxCodeId)
    await audit(orgId, actorId, "tax_code.deleted", taxCodeId, { before: { code: code.code, kind: code.kind } })
    return done(true)
  }

  /* ---------- rates ---------- */

  /**
   * Adds a rate row. A later open ended row closes the current open ended one in the same transaction (T5).
   * The code row is locked first, so two writers for one code are serialized and the overlap check holds.
   * A rate on a statutory code is data entered by a person: this method never invents a figure.
   * Adding a rate to a signed-off code clears the sign-off (the rate set was part of the review).
   */
  async function createRate(actorId: string, orgId: string, input: CreateTaxRateInput): Promise<Result<TaxRate, Code>> {
    if (!(await can(actorId, orgId, "create:tax-rate"))) return forbidden()
    return deps.transaction(async (tx) => {
      const code = await repo.lockCode(orgId, input.taxCodeId, tx)
      if (!code) return failWith(Err.TAX_CODE_NOT_FOUND)
      const existing = await repo.listRates(orgId, input.taxCodeId, tx)
      const plan = planRateInsert(existing, { effectiveFrom: input.effectiveFrom, effectiveTo: input.effectiveTo ?? null })
      if (!plan.ok) return failWith(plan.code)
      if (plan.closeRateId && plan.closeAt) await repo.closeRate(orgId, plan.closeRateId, plan.closeAt, tx)
      const row = await repo.insertRate(
        orgId,
        { taxCodeId: input.taxCodeId, rateBps: input.rateBps, effectiveFrom: input.effectiveFrom, effectiveTo: input.effectiveTo ?? null, note: input.note ?? null },
        tx
      )
      if (code.signedOffBy) {
        await repo.updateCode(orgId, code.id, clearSignOffPatch(code), tx)
        await audit(orgId, actorId, "tax_code.signoff_cleared", code.id, { reason: "rate_added", rateId: row.id })
      }
      await audit(orgId, actorId, "tax_rate.created", row.id, { after: { taxCodeId: row.taxCodeId, rateBps: row.rateBps, effectiveFrom: row.effectiveFrom, effectiveTo: row.effectiveTo }, closed: plan.closeRateId })
      return done(row)
    })
  }

  /**
   * Removes one rate row while its code is still DRAFT (#2254): the same-day
   * correction for a mistaken rate, matching the Draft badge the list shows.
   * Once the code leaves DRAFT the rate set is part of what documents may have
   * used, so removal refuses with TAX_CODE_NOT_DRAFT and a correction is a new
   * row (T5). Deleting a rate from a signed-off draft clears the sign-off,
   * exactly as adding one does: the reviewed rate set changed.
   */
  async function deleteRate(actorId: string, orgId: string, taxCodeId: string, rateId: string): Promise<Result<true, Code>> {
    if (!(await can(actorId, orgId, "delete:tax-rate"))) return forbidden()
    return deps.transaction(async (tx) => {
      const code = await repo.lockCode(orgId, taxCodeId, tx)
      if (!code) return failWith(Err.TAX_CODE_NOT_FOUND)
      if (code.status !== "DRAFT") return failWith(Err.TAX_CODE_NOT_DRAFT)
      const existing = await repo.listRates(orgId, taxCodeId, tx)
      const rate = existing.find((r) => r.id === rateId)
      if (!rate) return failWith(Err.TAX_RATE_NOT_FOUND)
      await repo.deleteRate(orgId, taxCodeId, rateId, tx)
      if (code.signedOffBy) {
        await repo.updateCode(orgId, code.id, clearSignOffPatch(code), tx)
        await audit(orgId, actorId, "tax_code.signoff_cleared", code.id, { reason: "rate_deleted", rateId })
      }
      await audit(orgId, actorId, "tax_rate.deleted", rateId, { before: { taxCodeId, rateBps: rate.rateBps, effectiveFrom: rate.effectiveFrom, effectiveTo: rate.effectiveTo } })
      return done(true)
    })
  }

  async function getEffectiveRate(orgId: string, taxCodeId: string, taxDate: string): Promise<Result<TaxRate, Code>> {
    const rate = await repo.findEffectiveRate(orgId, taxCodeId, taxDate)
    return rate ? done(rate) : failWith(Err.TAX_RATE_NOT_EFFECTIVE)
  }

  /* ---------- groups, classes, rules, party profiles, policy ---------- */

  async function createGroup(
    actorId: string,
    orgId: string,
    input: { code: string; nameEn: string; nameAr: string; nameTranslations?: Record<string, string>; members: readonly { taxCodeId: string; base?: "NET" | "NET_PLUS_PREVIOUS" }[] }
  ): Promise<Result<{ group: TaxGroup; members: TaxGroupMember[] }, TaxWriteCode>> {
    if (!(await can(actorId, orgId, "create:tax-group"))) return forbidden()
    if (input.members.length === 0) return failWith(Err.TAX_GROUP_INVALID)
    const ids = input.members.map((m) => m.taxCodeId)
    if (new Set(ids).size !== ids.length) return failWith(Err.TAX_GROUP_INVALID)
    const codes = await repo.findCodesByIds(orgId, ids)
    if (codes.length !== ids.length) return failWith(Err.TAX_CODE_NOT_FOUND)
    // A priced line is exclusive or inclusive, never both (calculator rule), so a group cannot mix them.
    const added = codes.some((c) => c.behavior === "ADDED")
    const included = codes.some((c) => c.behavior === "INCLUDED")
    if (added && included) return failWith(Err.TAX_GROUP_INVALID)
    const nameWrite = planTaxNameWrite({
      nameEn: input.nameEn.trim(),
      nameAr: input.nameAr.trim(),
      nameTranslations: input.nameTranslations,
    })
    if (!nameWrite.ok) return fail({ error: nameWrite.error, msg: nameWrite.msg })
    const r = await repo.insertGroup(
      orgId,
      {
        code: input.code.trim(),
        nameEn: (nameWrite.nameEn ?? input.nameEn).trim(),
        nameAr: (nameWrite.nameAr ?? input.nameAr).trim(),
        nameTranslations: nameWrite.translations,
        status: "DRAFT",
      },
      input.members.map((m, position) => ({ taxCodeId: m.taxCodeId, position, base: m.base ?? "NET" }))
    )
    if (!r.ok) return failWith(Err.TAX_CODE_TAKEN)
    await audit(orgId, actorId, "tax_group.created", r.group.id, { after: { code: r.group.code, members: ids } })
    return done({ group: r.group, members: r.members })
  }

  /** Validates group members the way createGroup does: non-empty, distinct, existing, never mixed behavior. */
  async function validateGroupMembers(
    orgId: string,
    members: readonly { taxCodeId: string; base?: "NET" | "NET_PLUS_PREVIOUS" }[]
  ): Promise<Result<true, Code>> {
    if (members.length === 0) return failWith(Err.TAX_GROUP_INVALID)
    const ids = members.map((m) => m.taxCodeId)
    if (new Set(ids).size !== ids.length) return failWith(Err.TAX_GROUP_INVALID)
    const codes = await repo.findCodesByIds(orgId, ids)
    if (codes.length !== ids.length) return failWith(Err.TAX_CODE_NOT_FOUND)
    const added = codes.some((c) => c.behavior === "ADDED")
    const included = codes.some((c) => c.behavior === "INCLUDED")
    if (added && included) return failWith(Err.TAX_GROUP_INVALID)
    return done(true)
  }

  async function updateGroup(
    actorId: string,
    orgId: string,
    groupId: string,
    patch: { nameEn?: string; nameAr?: string; nameTranslations?: Record<string, string>; members?: readonly { taxCodeId: string; base?: "NET" | "NET_PLUS_PREVIOUS" }[] }
  ): Promise<Result<{ group: TaxGroup; members: TaxGroupMember[] }, TaxWriteCode>> {
    if (!(await can(actorId, orgId, "update:tax-group"))) return forbidden()
    const before = await repo.findGroup(orgId, groupId)
    if (!before) return failWith(Err.TAX_GROUP_NOT_FOUND)
    if (patch.members) {
      const valid = await validateGroupMembers(orgId, patch.members)
      if (!valid.success) return valid
    }
    const nameWrite = planTaxNameWrite({
      nameEn: patch.nameEn?.trim(),
      nameAr: patch.nameAr?.trim(),
      nameTranslations: patch.nameTranslations,
    })
    if (!nameWrite.ok) return fail({ error: nameWrite.error, msg: nameWrite.msg })
    const r = await deps.transaction(async (tx) => {
      const set: Parameters<TaxServiceDeps["repository"]["updateGroup"]>[2] = {}
      if (nameWrite.nameEn !== undefined) set.nameEn = nameWrite.nameEn.trim()
      if (nameWrite.nameAr !== undefined) set.nameAr = nameWrite.nameAr.trim()
      if (Object.keys(nameWrite.translations).length > 0) set.nameTranslations = nameWrite.translations
      const group = Object.keys(set).length > 0 ? await repo.updateGroup(orgId, groupId, set, tx) : before.group
      if (!group) return null
      const members = patch.members
        ? await repo.replaceGroupMembers(orgId, groupId, patch.members.map((m, position) => ({ taxCodeId: m.taxCodeId, position, base: m.base ?? "NET" })), tx)
        : before.members
      return { group, members }
    })
    if (!r) return failWith(Err.TAX_GROUP_NOT_FOUND)
    await audit(orgId, actorId, "tax_group.updated", groupId, { before: { nameEn: before.group.nameEn, nameAr: before.group.nameAr, members: before.members.map((m) => m.taxCodeId) }, after: { nameEn: r.group.nameEn, nameAr: r.group.nameAr, members: r.members.map((m) => m.taxCodeId) } })
    return done(r)
  }

  /** DRAFT or INACTIVE to ACTIVE. Every member code must be ACTIVE first. */
  async function activateGroup(actorId: string, orgId: string, groupId: string): Promise<Result<TaxGroup, Code>> {
    if (!(await can(actorId, orgId, "update:tax-group"))) return forbidden()
    const before = await repo.findGroup(orgId, groupId)
    if (!before) return failWith(Err.TAX_GROUP_NOT_FOUND)
    const codes = await repo.findCodesByIds(orgId, before.members.map((m) => m.taxCodeId))
    if (codes.some((c) => c.status !== "ACTIVE")) return failWith(Err.TAX_CODE_INACTIVE)
    const row = await repo.updateGroup(orgId, groupId, { status: "ACTIVE" })
    if (!row) return failWith(Err.TAX_GROUP_NOT_FOUND)
    await audit(orgId, actorId, "tax_group.updated", groupId, { before: { status: before.group.status }, after: { status: "ACTIVE" } })
    return done(row)
  }

  async function deactivateGroup(actorId: string, orgId: string, groupId: string): Promise<Result<TaxGroup, Code>> {
    if (!(await can(actorId, orgId, "update:tax-group"))) return forbidden()
    const before = await repo.findGroup(orgId, groupId)
    if (!before) return failWith(Err.TAX_GROUP_NOT_FOUND)
    const row = await repo.updateGroup(orgId, groupId, { status: "INACTIVE" })
    if (!row) return failWith(Err.TAX_GROUP_NOT_FOUND)
    await audit(orgId, actorId, "tax_group.updated", groupId, { before: { status: before.group.status }, after: { status: "INACTIVE" } })
    return done(row)
  }

  /** Draft only: a group a rule resolves to is never deleted. */
  async function deleteGroup(actorId: string, orgId: string, groupId: string): Promise<Result<true, Code>> {
    if (!(await can(actorId, orgId, "delete:tax-group"))) return forbidden()
    const before = await repo.findGroup(orgId, groupId)
    if (!before) return failWith(Err.TAX_GROUP_NOT_FOUND)
    if (before.group.status !== "DRAFT") return failWith(Err.TAX_GROUP_NOT_DRAFT)
    await repo.deleteGroup(orgId, groupId)
    await audit(orgId, actorId, "tax_group.deleted", groupId, { before: { code: before.group.code } })
    return done(true)
  }

  async function createClass(
    actorId: string,
    orgId: string,
    input: { kind: TaxClass["kind"]; code: string; nameEn: string; nameAr: string; nameTranslations?: Record<string, string> }
  ): Promise<Result<TaxClass, TaxWriteCode>> {
    if (!(await can(actorId, orgId, "create:tax-class"))) return forbidden()
    const nameWrite = planTaxNameWrite({
      nameEn: input.nameEn.trim(),
      nameAr: input.nameAr.trim(),
      nameTranslations: input.nameTranslations,
    })
    if (!nameWrite.ok) return fail({ error: nameWrite.error, msg: nameWrite.msg })
    const r = await repo.insertClass(orgId, {
      kind: input.kind,
      code: input.code.trim(),
      nameEn: (nameWrite.nameEn ?? input.nameEn).trim(),
      nameAr: (nameWrite.nameAr ?? input.nameAr).trim(),
      nameTranslations: nameWrite.translations,
    })
    if (!r.ok) return failWith(Err.TAX_CODE_TAKEN)
    await audit(orgId, actorId, "tax_class.created", r.row.id, { after: { kind: r.row.kind, code: r.row.code } })
    return done(r.row)
  }

  async function updateClass(
    actorId: string,
    orgId: string,
    classId: string,
    patch: { nameEn?: string; nameAr?: string; nameTranslations?: Record<string, string>; isActive?: boolean }
  ): Promise<Result<TaxClass, TaxWriteCode>> {
    if (!(await can(actorId, orgId, "update:tax-class"))) return forbidden()
    const before = await repo.findClass(orgId, classId)
    if (!before) return failWith(Err.TAX_CLASS_NOT_FOUND)
    const nameWrite = planTaxNameWrite({
      nameEn: patch.nameEn?.trim(),
      nameAr: patch.nameAr?.trim(),
      nameTranslations: patch.nameTranslations,
    })
    if (!nameWrite.ok) return fail({ error: nameWrite.error, msg: nameWrite.msg })
    const set: Parameters<TaxServiceDeps["repository"]["updateClass"]>[2] = {}
    if (nameWrite.nameEn !== undefined) set.nameEn = nameWrite.nameEn.trim()
    if (nameWrite.nameAr !== undefined) set.nameAr = nameWrite.nameAr.trim()
    if (Object.keys(nameWrite.translations).length > 0) set.nameTranslations = nameWrite.translations
    if (patch.isActive !== undefined) set.isActive = patch.isActive
    const row = await repo.updateClass(orgId, classId, set)
    if (!row) return failWith(Err.TAX_CLASS_NOT_FOUND)
    await audit(orgId, actorId, "tax_class.updated", classId, { before, after: row })
    return done(row)
  }

  /** A class referenced by a rule or a party profile is not deleted. */
  async function deleteClass(actorId: string, orgId: string, classId: string): Promise<Result<true, Code>> {
    if (!(await can(actorId, orgId, "delete:tax-class"))) return forbidden()
    const before = await repo.findClass(orgId, classId)
    if (!before) return failWith(Err.TAX_CLASS_NOT_FOUND)
    if ((await repo.countClassRefs(orgId, classId)) > 0) return failWith(Err.TAX_CLASS_IN_USE)
    await repo.deleteClass(orgId, classId)
    await audit(orgId, actorId, "tax_class.deleted", classId, { before: { kind: before.kind, code: before.code } })
    return done(true)
  }

  /**
   * A region on a tax rule is unusable until a jurisdiction source is wired (#1904): the classifier compares it
   * with a value the document supplies, and nothing supplies one, so a rule carrying a region refuses every sale
   * whose lines would have matched it - at the till, not at configuration. Blank counts as absent, because that
   * is what an empty form field sends and an empty string is not a region the engine can match either.
   */
  function regionValue(value: string | null | undefined): string | null {
    const trimmed = (value ?? "").trim()
    return trimmed === "" ? null : trimmed
  }

  async function createRule(
    actorId: string,
    orgId: string,
    input: {
      priority: number
      effectiveFrom: string
      effectiveTo?: string | null
      direction?: TaxDirection | null
      documentType?: TaxDocumentType | null
      region?: string | null
      itemClassId?: string | null
      partyClassId?: string | null
      resultTaxCodeId?: string | null
      resultTaxGroupId?: string | null
    }
  ): Promise<Result<TaxRule, Code>> {
    if (!(await can(actorId, orgId, "create:tax-rule"))) return forbidden()
    // #1904: refused where the setting is made, so it cannot become a checkout that fails at the till.
    if (regionValue(input.region) !== null) return failWith(Err.TAX_REGION_NOT_USABLE)
    const hasCode = !!input.resultTaxCodeId
    const hasGroup = !!input.resultTaxGroupId
    if (hasCode === hasGroup) return failWith(Err.TAX_RULE_INVALID)
    if (input.resultTaxCodeId && !(await repo.findCodeById(orgId, input.resultTaxCodeId))) return failWith(Err.TAX_CODE_NOT_FOUND)
    if (input.resultTaxGroupId && !(await repo.findGroup(orgId, input.resultTaxGroupId))) return failWith(Err.TAX_GROUP_NOT_FOUND)
    if (input.itemClassId) {
      const c = await repo.findClass(orgId, input.itemClassId)
      if (!c) return failWith(Err.TAX_CLASS_NOT_FOUND)
      if (c.kind !== "ITEM") return failWith(Err.TAX_RULE_INVALID)
    }
    if (input.partyClassId) {
      const c = await repo.findClass(orgId, input.partyClassId)
      if (!c) return failWith(Err.TAX_CLASS_NOT_FOUND)
      if (c.kind !== "PARTY") return failWith(Err.TAX_RULE_INVALID)
    }
    const r = await repo.insertRule(orgId, {
      priority: input.priority,
      effectiveFrom: input.effectiveFrom,
      effectiveTo: input.effectiveTo ?? null,
      direction: input.direction ?? null,
      documentType: input.documentType ?? null,
      region: regionValue(input.region),
      itemClassId: input.itemClassId ?? null,
      partyClassId: input.partyClassId ?? null,
      resultTaxCodeId: input.resultTaxCodeId ?? null,
      resultTaxGroupId: input.resultTaxGroupId ?? null,
    })
    if (!r.ok) return failWith(Err.TAX_RULE_INVALID)
    await audit(orgId, actorId, "tax_rule.created", r.row.id, { after: { priority: r.row.priority } })
    return done(r.row)
  }

  /** The result must be exactly one code or group, and the classes must exist with the right kind. */
  async function validateRuleRefs(
    orgId: string,
    refs: { itemClassId?: string | null; partyClassId?: string | null; resultTaxCodeId?: string | null; resultTaxGroupId?: string | null }
  ): Promise<Result<true, Code>> {
    if (refs.resultTaxCodeId && !(await repo.findCodeById(orgId, refs.resultTaxCodeId))) return failWith(Err.TAX_CODE_NOT_FOUND)
    if (refs.resultTaxGroupId && !(await repo.findGroup(orgId, refs.resultTaxGroupId))) return failWith(Err.TAX_GROUP_NOT_FOUND)
    if (refs.itemClassId) {
      const c = await repo.findClass(orgId, refs.itemClassId)
      if (!c) return failWith(Err.TAX_CLASS_NOT_FOUND)
      if (c.kind !== "ITEM") return failWith(Err.TAX_RULE_INVALID)
    }
    if (refs.partyClassId) {
      const c = await repo.findClass(orgId, refs.partyClassId)
      if (!c) return failWith(Err.TAX_CLASS_NOT_FOUND)
      if (c.kind !== "PARTY") return failWith(Err.TAX_RULE_INVALID)
    }
    return done(true)
  }

  async function updateRule(
    actorId: string,
    orgId: string,
    ruleId: string,
    patch: Partial<{
      priority: number
      effectiveFrom: string
      effectiveTo: string | null
      direction: TaxDirection | null
      documentType: TaxDocumentType | null
      region: string | null
      itemClassId: string | null
      partyClassId: string | null
      resultTaxCodeId: string | null
      resultTaxGroupId: string | null
      isActive: boolean
    }>
  ): Promise<Result<TaxRule, Code>> {
    if (!(await can(actorId, orgId, "update:tax-rule"))) return forbidden()
    const before = (await repo.listRules(orgId)).find((r) => r.id === ruleId) ?? null
    if (!before) return failWith(Err.TAX_RULE_NOT_FOUND)
    // #1904: a region already on a rule can be cleared - that is the cure for a rule configured before this
    // guard existed - but it cannot be set or changed while no jurisdiction source is wired. Echoing the
    // stored value is not a change, so editing another field of such a rule still saves.
    if ("region" in patch) {
      const nextRegion = regionValue(patch.region)
      if (nextRegion !== null && nextRegion !== (before.region ?? null)) return failWith(Err.TAX_REGION_NOT_USABLE)
      patch = { ...patch, region: nextRegion }
    }
    const next = { ...before, ...patch }
    const hasCode = !!next.resultTaxCodeId
    const hasGroup = !!next.resultTaxGroupId
    if (hasCode === hasGroup) return failWith(Err.TAX_RULE_INVALID)
    const valid = await validateRuleRefs(orgId, next)
    if (!valid.success) return fail({ error: valid.error, msg: valid.msg })
    const r = await repo.updateRule(orgId, ruleId, patch)
    if (!r.ok) return failWith(Err.TAX_RULE_INVALID)
    await audit(orgId, actorId, "tax_rule.updated", ruleId, { before, after: r.row })
    return done(r.row)
  }

  async function deleteRule(actorId: string, orgId: string, ruleId: string): Promise<Result<true, Code>> {
    if (!(await can(actorId, orgId, "delete:tax-rule"))) return forbidden()
    const before = (await repo.listRules(orgId)).find((r) => r.id === ruleId) ?? null
    if (!before) return failWith(Err.TAX_RULE_NOT_FOUND)
    await repo.deleteRule(orgId, ruleId)
    await audit(orgId, actorId, "tax_rule.deleted", ruleId, { before: { priority: before.priority } })
    return done(true)
  }

  /**
   * Whether this organization's tax configuration can resolve anything for a direction (#1816), and if not,
   * why. Reads the same rows the classifier reads: the active rules that apply to the direction, whether an
   * active code exists at all, which classes an item, a category or a party actually carries, and which codes
   * have a rate in effect on the date. The decision itself is pure and lives in the contracts package.
   */
  async function ruleCoverage(
    actorId: string,
    orgId: string,
    direction: TaxDirection,
    taxDate: string
  ): Promise<Result<RuleCoverage, Code>> {
    if (!(await can(actorId, orgId, "list:tax-rule"))) return forbidden()
    const [codes, activeRules, rates, itemClassIds, partyClassIds] = await Promise.all([
      repo.listCodes(orgId),
      repo.listActiveRules(orgId, taxDate),
      repo.listAllRates(orgId),
      repo.listItemClassIdsInUse(orgId),
      repo.listPartyClassIdsInUse(orgId),
    ])
    const codesWithEffectiveRate = new Set(
      codes.filter((code) => pickEffectiveRate(rates.filter((r) => r.taxCodeId === code.id), taxDate) !== null).map((code) => code.id)
    )
    return done(
      diagnoseRuleCoverage({
        direction,
        hasActiveCode: codes.some((code) => code.status === "ACTIVE"),
        // The classifier compares direction as a string, so a rule applies when its direction is null or equal.
        rules: activeRules.filter((rule) => rule.direction === null || rule.direction === direction),
        itemClassIdsInUse: new Set(itemClassIds),
        partyClassIdsInUse: new Set(partyClassIds),
        codesWithEffectiveRate,
      })
    )
  }

  /** Default tax code or group for a line from the rules, by the line's tax date. Null when no rule matches. */
  async function resolveDefault(orgId: string, taxDate: string, ctx: RuleContext): Promise<{ taxCodeId: string | null; taxGroupId: string | null } | null> {
    const rules = await repo.listActiveRules(orgId, taxDate)
    const hit = resolveRule(rules, ctx)
    return hit ? { taxCodeId: hit.resultTaxCodeId, taxGroupId: hit.resultTaxGroupId } : null
  }

  async function upsertPartyProfile(
    actorId: string,
    orgId: string,
    input: Parameters<TaxServiceDeps["repository"]["upsertPartyProfile"]>[1]
  ): Promise<Result<TaxPartyProfile, Code>> {
    if (!(await can(actorId, orgId, "update:tax-party-profile"))) return forbidden()
    if (input.partyClassId) {
      const c = await repo.findClass(orgId, input.partyClassId)
      if (!c) return failWith(Err.TAX_CLASS_NOT_FOUND)
      if (c.kind !== "PARTY") return failWith(Err.TAX_RULE_INVALID)
    }
    const existing = await repo.findPartyProfile(orgId, input.partyId)
    const row = await repo.upsertPartyProfile(orgId, input)
    await audit(orgId, actorId, existing ? "tax_party_profile.updated" : "tax_party_profile.created", row.id, { partyId: row.partyId })
    return done(row)
  }

  async function deletePartyProfile(actorId: string, orgId: string, profileId: string): Promise<Result<true, Code>> {
    if (!(await can(actorId, orgId, "delete:tax-party-profile"))) return forbidden()
    const before = await repo.findPartyProfileById(orgId, profileId)
    if (!before) return failWith(Err.TAX_PARTY_PROFILE_NOT_FOUND)
    await repo.deletePartyProfile(orgId, profileId)
    await audit(orgId, actorId, "tax_party_profile.deleted", profileId, { partyId: before.partyId })
    return done(true)
  }

  /* ---------- reports (T7) ---------- */

  async function vatSummaryReport(actorId: string, orgId: string, from: string, to: string): Promise<Result<VatSummaryReport, Code>> {
    if (!(await can(actorId, orgId, "read:tax-report"))) return forbidden()
    return done(buildVatSummary(from, to, await repo.listReportLines(orgId, from, to)))
  }

  async function withholdingReport(actorId: string, orgId: string, from: string, to: string): Promise<Result<WithholdingReport, Code>> {
    if (!(await can(actorId, orgId, "read:tax-report"))) return forbidden()
    return done(buildWithholdingReport(from, to, await repo.listReportLines(orgId, from, to)))
  }

  async function taxLinesReport(actorId: string, orgId: string, from: string, to: string, limit: number): Promise<Result<TaxLinesReport, Code>> {
    if (!(await can(actorId, orgId, "read:tax-report"))) return forbidden()
    const rows = await repo.listReportLines(orgId, from, to, limit + 1)
    return done({ from, to, truncated: rows.length > limit, lines: rows.slice(0, limit) })
  }

  async function reconciliationReport(actorId: string, orgId: string, from: string, to: string): Promise<Result<TaxReconciliationReport, Code>> {
    if (!(await can(actorId, orgId, "read:tax-report"))) return forbidden()
    const [lines, journal] = await Promise.all([repo.listReportLines(orgId, from, to), repo.journalTaxTotals(orgId, from, to)])
    return done(buildReconciliation(from, to, lines, journal))
  }

  async function getPolicy(orgId: string): Promise<{ roundingMode: TaxRoundingMode }> {
    const row = await repo.findPolicy(orgId)
    return { roundingMode: (row?.roundingMode as TaxRoundingMode | undefined) ?? "PER_LINE" }
  }

  async function setPolicy(actorId: string, orgId: string, roundingMode: TaxRoundingMode): Promise<Result<TaxPolicy, Code>> {
    if (!(await can(actorId, orgId, "update:tax-policy"))) return forbidden()
    const before = await getPolicy(orgId)
    const row = await repo.upsertPolicy(orgId, roundingMode)
    await audit(orgId, actorId, "tax_policy.updated", row.id, { before, after: { roundingMode } })
    return done(row)
  }

  /* ---------- calculation port ---------- */

  const calculate: TaxCalculationPort["calculate"] = async (orgId, request, tx) => {
    const policy = request.roundingMode ?? (await getPolicy(orgId)).roundingMode

    // Resolve every distinct code or group once. One call per document.
    const groupIds = [...new Set(request.lines.map((l) => l.taxGroupId).filter((v): v is string => !!v))]
    const groups = new Map<string, { group: TaxGroup; members: TaxGroupMember[] }>()
    for (const id of groupIds) {
      const g = await repo.findGroup(orgId, id, tx)
      if (!g) return failWith(Err.TAX_GROUP_NOT_FOUND)
      if (g.group.status !== "ACTIVE") return failWith(Err.TAX_CODE_INACTIVE)
      groups.set(id, g)
    }
    const codeIds = new Set<string>()
    for (const l of request.lines) {
      if (l.taxCodeId && l.taxGroupId) return failWith(Err.TAX_GROUP_INVALID)
      if (!l.taxCodeId && !l.taxGroupId) return failWith(Err.TAX_CALC_NO_COMPONENTS)
      if (l.taxCodeId) codeIds.add(l.taxCodeId)
    }
    for (const g of groups.values()) for (const m of g.members) codeIds.add(m.taxCodeId)
    const codes = new Map((await repo.findCodesByIds(orgId, [...codeIds], tx)).map((c) => [c.id, c]))
    const rates = new Map<string, TaxRate | null>()

    const componentFor = async (codeId: string, base: "NET" | "NET_PLUS_PREVIOUS"): Promise<Result<{ input: TaxComponentInput; rateId: string | null; recoverable: boolean }, Code>> => {
      const code = codes.get(codeId)
      if (!code) return failWith(Err.TAX_CODE_NOT_FOUND)
      if (code.status !== "ACTIVE") return failWith(Err.TAX_CODE_INACTIVE)
      if (code.direction !== "BOTH" && code.direction !== request.direction) return failWith(Err.TAX_DIRECTION_MISMATCH)
      let rateBps = 0
      let rateId: string | null = null
      if (code.behavior !== "EXEMPT" && code.behavior !== "ZERO_RATED") {
        if (!rates.has(codeId)) rates.set(codeId, await repo.findEffectiveRate(orgId, codeId, request.taxDate, tx))
        const rate = rates.get(codeId) ?? null
        if (!rate) return failWith(Err.TAX_RATE_NOT_EFFECTIVE)
        rateBps = rate.rateBps
        rateId = rate.id
      }
      const input: TaxComponentInput = {
        taxCodeId: code.id,
        behavior: code.behavior as TaxComponentInput["behavior"],
        rateBps,
        base,
        ...(code.behavior === "WITHHELD" ? { withholdingBase: (code.withholdingBase ?? "NET") as "NET" | "GROSS" } : {}),
      }
      return done({ input, rateId, recoverable: code.recoverable })
    }

    const meta: { rateId: string | null; recoverable: boolean }[][] = []
    const lines = []
    for (const l of request.lines) {
      const comps: TaxComponentInput[] = []
      const m: { rateId: string | null; recoverable: boolean }[] = []
      const members = l.taxGroupId ? (groups.get(l.taxGroupId)?.members ?? []) : [{ taxCodeId: l.taxCodeId!, base: "NET" as const }]
      for (const member of members) {
        const c = await componentFor(member.taxCodeId, member.base as "NET" | "NET_PLUS_PREVIOUS")
        if (!c.success) return c
        comps.push(c.data.input)
        m.push({ rateId: c.data.rateId, recoverable: c.data.recoverable })
      }
      meta.push(m)
      lines.push({ lineId: l.lineId, amountMinor: l.amountMinor, components: comps })
    }

    const calc = calculateTax({ lines, roundingMode: policy })
    if (!calc.ok) return failWith(calc.code)

    const snapshot: TaxSnapshotRow[] = []
    calc.value.lines.forEach((line, li) => {
      line.components.forEach((c, position) => {
        const info = meta[li]?.[position]
        snapshot.push({
          lineId: line.lineId,
          position,
          taxCodeId: c.taxCodeId,
          rateVersionId: info?.rateId ?? null,
          rateBps: c.rateBps,
          behavior: c.behavior,
          baseMinor: c.baseMinor,
          taxMinor: c.taxMinor,
          recoverable: info?.recoverable ?? true,
          taxDate: request.taxDate,
        })
      })
    })
    return done({ output: calc.value, snapshot, roundingMode: policy })
  }

  /** Writes the snapshot rows of one document in the caller's transaction (T12). Rows are never updated (T5). */
  async function writeSnapshot(
    orgId: string,
    documentType: TaxDocumentType,
    documentId: string,
    rows: readonly TaxSnapshotRow[],
    tx: Tx
  ): Promise<Result<true, Code>> {
    const r = await repo.insertTaxLines(
      orgId,
      rows.map((row) => ({ ...row, documentType, documentId })),
      tx
    )
    return r.ok ? done(true) : failWith(Err.TAX_LINE_SNAPSHOT_EXISTS)
  }

  /**
   * Credit note and return reversal (T9): writes the credited share of the original document's snapshot rows as new
   * rows of the credit document, in the caller's transaction. Nothing is recalculated, so a rate change after the
   * original never changes a credit. An original with no snapshot rows is a legacy document: nothing is written and
   * the caller keeps its legacy path.
   */
  async function reverseSnapshot(
    orgId: string,
    input: {
      originalType: TaxDocumentType
      originalId: string
      creditType: TaxDocumentType
      creditId: string
      taxDate: string
      originalNetMinor: bigint
      creditNetMinor: bigint
      creditTaxMinor: bigint
    },
    tx: Tx
  ): Promise<Result<{ written: number; withheldMinor: bigint }, Code>> {
    const original = await repo.listTaxLines(orgId, input.originalType, input.originalId, tx)
    if (original.length === 0) return done({ written: 0, withheldMinor: 0n })
    const reversed = reverseTaxSnapshot(
      original.map((r) => ({
        lineId: r.lineId,
        position: r.position,
        taxCodeId: r.taxCodeId,
        rateVersionId: r.rateVersionId,
        rateBps: r.rateBps,
        behavior: r.behavior as TaxBehavior,
        baseMinor: r.baseMinor,
        taxMinor: r.taxMinor,
        recoverable: r.recoverable,
      })),
      input.originalNetMinor,
      input.creditNetMinor,
      input.creditTaxMinor
    )
    const r = await repo.insertTaxLines(
      orgId,
      reversed.map((row) => ({ ...row, taxDate: input.taxDate, documentType: input.creditType, documentId: input.creditId })),
      tx
    )
    const withheldMinor = reversed.filter((row) => row.behavior === "WITHHELD").reduce((sum, row) => sum + row.taxMinor, 0n)
    return r.ok ? done({ written: reversed.length, withheldMinor }) : failWith(Err.TAX_LINE_SNAPSHOT_EXISTS)
  }

  /**
   * Per line credit (supplier credit notes, T9): the credited share of each original document line's snapshot rows,
   * read-only, so a draft can show the tax it will credit and the post can write exactly the same rows. A line whose
   * original has no snapshot rows is legacy and is absent from the result.
   */
  async function previewLineReversal(
    orgId: string,
    input: { originalType: TaxDocumentType; shares: readonly { key: string; originalId: string; lineId: string; originalNetMinor: bigint; creditNetMinor: bigint; priorCreditNetMinor?: bigint; priorCreditedTaxMinor?: bigint }[] },
    tx?: Tx
  ): Promise<
    Result<
      {
        lines: Map<string, { recoverableMinor: bigint; nonRecoverableMinor: bigint; withheldMinor: bigint }>
        rows: { lineId: string; position: number; taxCodeId: string; rateVersionId: string | null; rateBps: number; behavior: TaxBehavior; baseMinor: bigint; taxMinor: bigint; recoverable: boolean }[]
      },
      Code
    >
  > {
    const lines = new Map<string, { recoverableMinor: bigint; nonRecoverableMinor: bigint; withheldMinor: bigint }>()
    const rows: { lineId: string; position: number; taxCodeId: string; rateVersionId: string | null; rateBps: number; behavior: TaxBehavior; baseMinor: bigint; taxMinor: bigint; recoverable: boolean }[] = []
    const byDoc = new Map<string, Awaited<ReturnType<typeof repo.listTaxLines>>>()
    // Shares of one line in a single preview accumulate, so cumulative rounding spans the whole note.
    const inCall = new Map<string, { net: bigint; tax: bigint }>()
    for (const share of input.shares) {
      if (!byDoc.has(share.originalId)) byDoc.set(share.originalId, await repo.listTaxLines(orgId, input.originalType, share.originalId, tx))
      const original = (byDoc.get(share.originalId) ?? []).filter((r) => r.lineId === share.lineId)
      if (original.length === 0) continue
      const r = reverseLineTax(
        original.map((o) => ({
          lineId: o.lineId,
          position: o.position,
          taxCodeId: o.taxCodeId,
          rateVersionId: o.rateVersionId,
          rateBps: o.rateBps,
          behavior: o.behavior as TaxBehavior,
          baseMinor: o.baseMinor,
          taxMinor: o.taxMinor,
          recoverable: o.recoverable,
        })),
        share.originalNetMinor,
        share.creditNetMinor,
        {
          priorCreditNetMinor: (share.priorCreditNetMinor ?? 0n) + (inCall.get(`${share.originalId}:${share.lineId}`)?.net ?? 0n),
          priorCreditedTaxMinor: (share.priorCreditedTaxMinor ?? 0n) + (inCall.get(`${share.originalId}:${share.lineId}`)?.tax ?? 0n),
        }
      )
      const acc = inCall.get(`${share.originalId}:${share.lineId}`) ?? { net: 0n, tax: 0n }
      inCall.set(`${share.originalId}:${share.lineId}`, { net: acc.net + share.creditNetMinor, tax: acc.tax + r.recoverableMinor + r.nonRecoverableMinor })
      const prior = lines.get(share.key) ?? { recoverableMinor: 0n, nonRecoverableMinor: 0n, withheldMinor: 0n }
      lines.set(share.key, {
        recoverableMinor: prior.recoverableMinor + r.recoverableMinor,
        nonRecoverableMinor: prior.nonRecoverableMinor + r.nonRecoverableMinor,
        withheldMinor: prior.withheldMinor + r.withheldMinor,
      })
      rows.push(...r.rows)
    }
    return done({ lines, rows })
  }

  /** Writes previewed credit rows as the snapshot of the credit document, in the caller's transaction (T12). */
  async function writeReversalRows(
    orgId: string,
    input: { creditType: TaxDocumentType; creditId: string; taxDate: string; rows: readonly Omit<TaxSnapshotRow, "taxDate">[] },
    tx: Tx
  ): Promise<Result<{ written: number }, Code>> {
    const r = await repo.insertTaxLines(
      orgId,
      input.rows.map((row) => ({ ...row, taxDate: input.taxDate, documentType: input.creditType, documentId: input.creditId })),
      tx
    )
    return r.ok ? done({ written: input.rows.length }) : failWith(Err.TAX_LINE_SNAPSHOT_EXISTS)
  }

  /**
   * Seeds a country pack as DRAFT structure (SEED-EGYPT.md, T6). Idempotent: a code is matched by system_key, a class
   * by kind and code, a rule by priority, and an existing row is never touched, so an edited or signed-off row stays
   * as it is. The pack has no rate, so nothing seeded can be used by a document until a person adds a rate with its
   * source and signs the code off (D-TAX-3). Rules are seeded inactive. An unknown pack id seeds nothing.
   */
  async function seedCountryPack(
    actorId: string,
    orgId: string,
    packId: string
  ): Promise<Result<{ codesCreated: number; classesCreated: number; rulesCreated: number; skipped: number }, Code>> {
    if (!(await can(actorId, orgId, "create:tax-code"))) return forbidden()
    if (!(await can(actorId, orgId, "create:tax-class"))) return forbidden()
    if (!(await can(actorId, orgId, "create:tax-rule"))) return forbidden()
    const pack = TAX_COUNTRY_PACKS[packId]
    const counts = { codesCreated: 0, classesCreated: 0, rulesCreated: 0, skipped: 0 }
    if (!pack) return done(counts)

    const codeByKey = new Map<string, TaxCode>()
    for (const c of await repo.listCodes(orgId)) if (c.systemKey) codeByKey.set(c.systemKey, c)
    for (const def of pack.codes) {
      if (codeByKey.has(def.systemKey)) {
        counts.skipped++
        continue
      }
      const r = await repo.insertCode(orgId, {
        code: def.systemKey,
        nameEn: def.nameEn,
        nameAr: def.nameAr,
        nameTranslations: { ar: def.nameAr },
        kind: def.kind,
        direction: def.direction,
        behavior: def.behavior,
        withholdingBase: def.withholdingBase,
        recoverable: def.recoverable,
        status: "DRAFT",
        sourceRef: null,
        systemKey: def.systemKey,
      })
      if (!r.ok) {
        // The code string is taken by an organization row: leave it alone and do not bind the pack to it.
        counts.skipped++
        continue
      }
      codeByKey.set(def.systemKey, r.row)
      counts.codesCreated++
    }

    const classByCode = new Map<string, TaxClass>()
    for (const c of await repo.listClasses(orgId)) classByCode.set(`${c.kind}:${c.code}`, c)
    for (const def of pack.classes) {
      const existing = classByCode.get(`${def.kind}:${def.code}`)
      if (existing) {
        counts.skipped++
        continue
      }
      const r = await repo.insertClass(orgId, { kind: def.kind, code: def.code, nameEn: def.nameEn, nameAr: def.nameAr, nameTranslations: { ar: def.nameAr } })
      if (!r.ok) {
        counts.skipped++
        continue
      }
      classByCode.set(`${def.kind}:${def.code}`, r.row)
      counts.classesCreated++
    }

    const takenPriorities = new Set((await repo.listRules(orgId)).map((r) => r.priority))
    for (const def of pack.rules) {
      const result = codeByKey.get(def.resultCodeKey)
      const itemClass = def.itemClassCode ? classByCode.get(`ITEM:${def.itemClassCode}`) : undefined
      const partyClass = def.partyClassCode ? classByCode.get(`PARTY:${def.partyClassCode}`) : undefined
      const missing = !result || (def.itemClassCode && !itemClass) || (def.partyClassCode && !partyClass)
      if (missing || takenPriorities.has(def.priority)) {
        counts.skipped++
        continue
      }
      const r = await repo.insertRule(orgId, {
        priority: def.priority,
        effectiveFrom: EGYPT_RULE_PLACEHOLDER_FROM,
        effectiveTo: null,
        direction: def.direction,
        documentType: null,
        region: null,
        itemClassId: itemClass?.id ?? null,
        partyClassId: partyClass?.id ?? null,
        resultTaxCodeId: result.id,
        resultTaxGroupId: null,
        isActive: false,
      })
      if (!r.ok) {
        counts.skipped++
        continue
      }
      takenPriorities.add(def.priority)
      counts.rulesCreated++
    }

    await audit(orgId, actorId, "tax_pack.seeded", orgId, { after: { pack: packId, ...counts } })
    return done(counts)
  }

  return {
    createCode,
    seedCountryPack,
    signOffCode,
    activateCode,
    deactivateCode,
    updateCode,
    deleteCode,
    createRate,
    deleteRate,
    getEffectiveRate,
    createGroup,
    updateGroup,
    activateGroup,
    deactivateGroup,
    deleteGroup,
    createClass,
    updateClass,
    deleteClass,
    createRule,
    updateRule,
    deleteRule,
    resolveDefault,
    upsertPartyProfile,
    deletePartyProfile,
    getPolicy,
    setPolicy,
    calculate,
    writeSnapshot,
    reverseSnapshot,
    previewLineReversal,
    writeReversalRows,
    vatSummaryReport,
    withholdingReport,
    taxLinesReport,
    reconciliationReport,
    getCode: (orgId: string, id: string) => repo.findCodeById(orgId, id),
    getGroup: (orgId: string, id: string) => repo.findGroup(orgId, id),
    listCodes: (orgId: string) => repo.listCodes(orgId),
    listRates: (orgId: string, taxCodeId: string) => repo.listRates(orgId, taxCodeId),
    listGroups: (orgId: string) => repo.listGroups(orgId),
    listClasses: (orgId: string) => repo.listClasses(orgId),
    listRules: (orgId: string) => repo.listRules(orgId),
    ruleCoverage,
    listPartyProfiles: (orgId: string) => repo.listPartyProfiles(orgId),
    getPartyProfile: (orgId: string, id: string) => repo.findPartyProfileById(orgId, id),
    listTaxLines: (orgId: string, documentType: TaxDocumentType, documentId: string) => repo.listTaxLines(orgId, documentType, documentId),
  }
}

export type TaxService = ReturnType<typeof createTaxService>
export { pickEffectiveRate }
export type { TaxCodeStatus }
