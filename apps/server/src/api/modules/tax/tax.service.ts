import {
  TAX_STATUTORY_KINDS,
  TaxErrorCode as Err,
  RoleErrorCode,
  calculateTax,
  type TaxCalcOutput,
  type TaxComponentInput,
  type TaxRoundingMode,
} from "@avuny/contracts"
import type { NewTaxLine, TaxCode, TaxGroup, TaxGroupMember, TaxRate, TaxRule, TaxClass, TaxPartyProfile, TaxPolicy, Tx } from "@avuny/db"
import { fail, ok, type Result } from "@avuny/utils"
import { taxErrorsHttpMap } from "./tax.errors.js"
import { pickEffectiveRate, planRateInsert } from "./tax.rates.js"
import { resolveRule, type RuleContext } from "./tax.resolve.js"
import type { Code, TaxAction, TaxCodeKind, TaxCodeStatus, TaxDirection, TaxDocumentType, TaxServiceDeps } from "./tax.types.js"

const failWith = (code: Err) => fail({ error: code, msg: taxErrorsHttpMap[code].responseMessage })
const done = <T,>(data: T) => ok({ data })
const forbidden = () => fail({ error: RoleErrorCode.ROLE_PERMISSION_DENIED, msg: "You do not have permission to perform this action" })

const isStatutory = (kind: TaxCodeKind) => (TAX_STATUTORY_KINDS as readonly string[]).includes(kind)

export type CreateTaxCodeInput = {
  code: string
  nameEn: string
  nameAr: string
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

  async function createCode(actorId: string, orgId: string, input: CreateTaxCodeInput): Promise<Result<TaxCode, Code>> {
    if (!(await can(actorId, orgId, "write"))) return forbidden()
    const r = await repo.insertCode(orgId, {
      code: input.code.trim(),
      nameEn: input.nameEn.trim(),
      nameAr: input.nameAr.trim(),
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
    if (!(await can(actorId, orgId, "signoff"))) return forbidden()
    const code = await repo.findCodeById(orgId, taxCodeId)
    if (!code) return failWith(Err.TAX_CODE_NOT_FOUND)
    const row = await repo.updateCode(orgId, taxCodeId, { signedOffBy: actorId, signedOffAt: new Date() })
    if (!row) return failWith(Err.TAX_CODE_NOT_FOUND)
    await audit(orgId, actorId, "tax_code.signed_off", taxCodeId, { before: { signedOffBy: code.signedOffBy }, after: { signedOffBy: actorId } })
    return done(row)
  }

  /** DRAFT or INACTIVE to ACTIVE. A statutory kind needs a recorded sign-off first (SPEC section 6). */
  async function activateCode(actorId: string, orgId: string, taxCodeId: string): Promise<Result<TaxCode, Code>> {
    if (!(await can(actorId, orgId, "write"))) return forbidden()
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
    if (!(await can(actorId, orgId, "write"))) return forbidden()
    const code = await repo.findCodeById(orgId, taxCodeId)
    if (!code) return failWith(Err.TAX_CODE_NOT_FOUND)
    const row = await repo.updateCode(orgId, taxCodeId, { status: "INACTIVE" })
    if (!row) return failWith(Err.TAX_CODE_NOT_FOUND)
    await audit(orgId, actorId, "tax_code.deactivated", taxCodeId, { before: { status: code.status }, after: { status: "INACTIVE" } })
    return done(row)
  }

  /* ---------- rates ---------- */

  /**
   * Adds a rate row. A later open ended row closes the current open ended one in the same transaction (T5).
   * The code row is locked first, so two writers for one code are serialized and the overlap check holds.
   * A rate on a statutory code is data entered by a person: this method never invents a figure.
   */
  async function createRate(actorId: string, orgId: string, input: CreateTaxRateInput): Promise<Result<TaxRate, Code>> {
    if (!(await can(actorId, orgId, "write"))) return forbidden()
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
      await audit(orgId, actorId, "tax_rate.created", row.id, { after: { taxCodeId: row.taxCodeId, rateBps: row.rateBps, effectiveFrom: row.effectiveFrom, effectiveTo: row.effectiveTo }, closed: plan.closeRateId })
      return done(row)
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
    input: { code: string; nameEn: string; nameAr: string; members: readonly { taxCodeId: string; base?: "NET" | "NET_PLUS_PREVIOUS" }[] }
  ): Promise<Result<{ group: TaxGroup; members: TaxGroupMember[] }, Code>> {
    if (!(await can(actorId, orgId, "write"))) return forbidden()
    if (input.members.length === 0) return failWith(Err.TAX_GROUP_INVALID)
    const ids = input.members.map((m) => m.taxCodeId)
    if (new Set(ids).size !== ids.length) return failWith(Err.TAX_GROUP_INVALID)
    const codes = await repo.findCodesByIds(orgId, ids)
    if (codes.length !== ids.length) return failWith(Err.TAX_CODE_NOT_FOUND)
    // A priced line is exclusive or inclusive, never both (calculator rule), so a group cannot mix them.
    const added = codes.some((c) => c.behavior === "ADDED")
    const included = codes.some((c) => c.behavior === "INCLUDED")
    if (added && included) return failWith(Err.TAX_GROUP_INVALID)
    const r = await repo.insertGroup(
      orgId,
      { code: input.code.trim(), nameEn: input.nameEn.trim(), nameAr: input.nameAr.trim(), status: "DRAFT" },
      input.members.map((m, position) => ({ taxCodeId: m.taxCodeId, position, base: m.base ?? "NET" }))
    )
    if (!r.ok) return failWith(Err.TAX_CODE_TAKEN)
    await audit(orgId, actorId, "tax_group.created", r.group.id, { after: { code: r.group.code, members: ids } })
    return done({ group: r.group, members: r.members })
  }

  async function createClass(
    actorId: string,
    orgId: string,
    input: { kind: TaxClass["kind"]; code: string; nameEn: string; nameAr: string }
  ): Promise<Result<TaxClass, Code>> {
    if (!(await can(actorId, orgId, "write"))) return forbidden()
    const r = await repo.insertClass(orgId, { kind: input.kind, code: input.code.trim(), nameEn: input.nameEn.trim(), nameAr: input.nameAr.trim() })
    if (!r.ok) return failWith(Err.TAX_CODE_TAKEN)
    await audit(orgId, actorId, "tax_class.created", r.row.id, { after: { kind: r.row.kind, code: r.row.code } })
    return done(r.row)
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
    if (!(await can(actorId, orgId, "write"))) return forbidden()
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
      region: input.region ?? null,
      itemClassId: input.itemClassId ?? null,
      partyClassId: input.partyClassId ?? null,
      resultTaxCodeId: input.resultTaxCodeId ?? null,
      resultTaxGroupId: input.resultTaxGroupId ?? null,
    })
    if (!r.ok) return failWith(Err.TAX_RULE_INVALID)
    await audit(orgId, actorId, "tax_rule.created", r.row.id, { after: { priority: r.row.priority } })
    return done(r.row)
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
    if (!(await can(actorId, orgId, "write"))) return forbidden()
    if (input.partyClassId) {
      const c = await repo.findClass(orgId, input.partyClassId)
      if (!c) return failWith(Err.TAX_CLASS_NOT_FOUND)
      if (c.kind !== "PARTY") return failWith(Err.TAX_RULE_INVALID)
    }
    const row = await repo.upsertPartyProfile(orgId, input)
    await audit(orgId, actorId, "tax_party_profile.updated", row.id, { partyId: row.partyId })
    return done(row)
  }

  async function getPolicy(orgId: string): Promise<{ roundingMode: TaxRoundingMode }> {
    const row = await repo.findPolicy(orgId)
    return { roundingMode: (row?.roundingMode as TaxRoundingMode | undefined) ?? "PER_LINE" }
  }

  async function setPolicy(actorId: string, orgId: string, roundingMode: TaxRoundingMode): Promise<Result<TaxPolicy, Code>> {
    if (!(await can(actorId, orgId, "write"))) return forbidden()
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

  return {
    createCode,
    signOffCode,
    activateCode,
    deactivateCode,
    createRate,
    getEffectiveRate,
    createGroup,
    createClass,
    createRule,
    resolveDefault,
    upsertPartyProfile,
    getPolicy,
    setPolicy,
    calculate,
    writeSnapshot,
    listCodes: (orgId: string) => repo.listCodes(orgId),
    listRates: (orgId: string, taxCodeId: string) => repo.listRates(orgId, taxCodeId),
    listTaxLines: (orgId: string, documentType: TaxDocumentType, documentId: string) => repo.listTaxLines(orgId, documentType, documentId),
  }
}

export type TaxService = ReturnType<typeof createTaxService>
export { pickEffectiveRate }
export type { TaxCodeStatus }
