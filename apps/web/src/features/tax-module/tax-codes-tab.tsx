import { useState } from "react"
import { useTranslation } from "react-i18next"
import { taxDisplayName, taxNameArDraft, taxNamePayload } from "./tax-name"
import { parseRatePercent } from "./tax-rate-percent"
import { TAX_STATUTORY_KINDS } from "@avuny/contracts/tax"
import { parseApiError } from "@workspace/ui/lib/api-error"
import { Button } from "@workspace/ui/components/button"
import { Input } from "@workspace/ui/components/input"

import {
  useTaxAbilities,
  useTaxCodeMutations,
  useTaxCodes,
  useTaxRateMutations,
  useTaxRates,
} from "./tax-api"
import { useTaxLabels } from "./labels"
import type { TaxCode } from "./types"

type Draft = {
  id: string | null
  code: string
  nameEn: string
  nameAr: string
  kind: string
  direction: string
  behavior: string
  withholdingBase: string
  recoverable: boolean
  sourceRef: string
}

const KINDS = [
  "VAT",
  "WITHHOLDING",
  "INCOME",
  "TABLE",
  "STAMP",
  "OTHER",
] as const
const DIRECTIONS = ["SALES", "PURCHASES", "BOTH", "PAYROLL"] as const
const BEHAVIORS = [
  "ADDED",
  "INCLUDED",
  "WITHHELD",
  "EXEMPT",
  "ZERO_RATED",
] as const
const BASES = ["NET", "GROSS"] as const

const EMPTY: Draft = {
  id: null,
  code: "",
  nameEn: "",
  nameAr: "",
  kind: "VAT",
  direction: "SALES",
  behavior: "ADDED",
  withholdingBase: "NET",
  recoverable: false,
  sourceRef: "",
}

function StatusBadge({ status }: { status: TaxCode["status"] }) {
  const labels = useTaxLabels()
  const cls =
    status === "ACTIVE"
      ? "bg-green-100 text-green-800 dark:bg-green-900 dark:text-green-100"
      : status === "DRAFT"
        ? "bg-amber-100 text-amber-800 dark:bg-amber-900 dark:text-amber-100"
        : "bg-muted text-muted-foreground"
  const label = labels.statuses[status] ?? status
  return <span className={`rounded px-1.5 py-0.5 text-xs ${cls}`}>{label}</span>
}

/**
 * The rates panel (#1743). A rate is part of what a sign-off reviews, so saving one clears the
 * sign-off, and on a statutory ACTIVE code the status drops back to DRAFT (D-TAX-3,
 * `clearSignOffPatch` on the server). That revocation is the intended rule and it is tested, but
 * it used to happen with nothing said about it: the panel looked like a plain list, the save
 * looked like a plain save, and the first sign the code had changed was a badge somewhere else.
 *
 * So the panel states the rule while a signed-off code is open, the save asks first and names
 * exactly what it takes away, and the result says what happened.
 */
function RatesPanel({ orgId, code }: { orgId: string; code: TaxCode }) {
  const { t } = useTranslation("tax")
  const abilities = useTaxAbilities(orgId)
  const { rates } = useTaxRates(orgId, code.id)
  const { create, remove } = useTaxRateMutations(orgId, code.id)
  const [draft, setDraft] = useState<{
    ratePercent: string
    effectiveFrom: string
    note: string
  } | null>(null)
  const [deletingRateId, setDeletingRateId] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const signedOff = code.signedOffBy != null
  // A statutory ACTIVE code is the case that loses its status, not only its sign-off, so the
  // warning has to say which of the two is about to happen rather than hedge between them.
  const dropsToDraft =
    signedOff &&
    code.status === "ACTIVE" &&
    (TAX_STATUTORY_KINDS as readonly string[]).includes(code.kind)
  const [confirmingRevoke, setConfirmingRevoke] = useState(false)
  // Which revocation the last save performed, captured at save time: the code refetches to DRAFT
  // afterwards, and a message derived from the live row would then understate what happened.
  const [revoked, setRevoked] = useState<"draft" | "signoff" | null>(null)

  const startDraft = () => {
    setError(null)
    setConfirmingRevoke(false)
    setRevoked(null)
    setDraft({ ratePercent: "", effectiveFrom: "", note: "" })
  }

  const save = async () => {
    if (!draft) return
    setError(null)
    // Entry is in percent (#2254): 14 means 14%. The contract stays in basis
    // points, converted here, so the natural reading of a VAT rate can no
    // longer save as 0.14%.
    //
    // Validate before asking. The other order opens the revoke question for an entry that could
    // never be saved, which teaches a person to dismiss the one warning that matters (bot-002 on
    // this PR, 17 Dec). Each failure says what is actually wrong (#1768).
    const parsed = parseRatePercent(draft.ratePercent)
    if (!parsed.ok) {
      return setError(
        parsed.reason === "negative"
          ? t("codes.rateNegative")
          : parsed.reason === "aboveCeiling"
            ? t("codes.rateAboveCeiling")
            : t("codes.rateInvalidPercent")
      )
    }
    const rateBps = parsed.rateBps
    if (!draft.effectiveFrom) return setError(t("codes.rateNeedsDate"))
    // The first press opens the confirmation and writes nothing: a person reads what the save
    // revokes before it is revoked.
    if (signedOff && !confirmingRevoke) return setConfirmingRevoke(true)
    try {
      await create.mutateAsync({
        orgId,
        data: {
          taxCodeId: code.id,
          rateBps,
          effectiveFrom: draft.effectiveFrom,
          note: draft.note || undefined,
        },
      })
      setDraft(null)
      setConfirmingRevoke(false)
      setRevoked(signedOff ? (dropsToDraft ? "draft" : "signoff") : null)
    } catch (e) {
      setError(parseApiError(e).message || null)
    }
  }

  return (
    <div
      className="flex flex-col gap-2 rounded-md border border-dashed p-3"
      data-testid={`rates-${code.code}`}
    >
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-medium">{t("codes.rates")}</h3>
        {abilities.canCreate ? (
          <Button size="sm" variant="outline" onClick={startDraft}>
            {t("codes.addRate")}
          </Button>
        ) : null}
      </div>
      {signedOff ? (
        <p
          className="text-sm text-muted-foreground"
          data-testid={`rate-signoff-rule-${code.code}`}
        >
          {dropsToDraft
            ? t("codes.rateSignoffRuleDraft")
            : t("codes.rateSignoffRuleOnly")}
        </p>
      ) : null}
      {revoked ? (
        <p
          className="text-sm font-medium"
          role="status"
          data-testid={`rate-signoff-revoked-${code.code}`}
        >
          {revoked === "draft"
            ? t("codes.rateRevokedDraft", { code: code.code })
            : t("codes.rateRevokedOnly", { code: code.code })}
        </p>
      ) : null}
      {error ? <p className="text-sm text-destructive">{error}</p> : null}
      {draft ? (
        <div className="flex flex-wrap items-end gap-2">
          {/* The percent unit is rendered, not only announced (#2254): the
              placeholder disappears once a value is typed, so an aria-only
              label left "14" with no visible unit in the captures. The
              wrapping label is the input's accessible name. */}
          <label className="flex items-center gap-2 text-sm">
            {t("codes.ratePercent")}
            <Input
              className="w-32"
              value={draft.ratePercent}
              onChange={(e) =>
                setDraft({ ...draft, ratePercent: e.target.value })
              }
              placeholder={t("codes.ratePercentPlaceholder")}
              inputMode="decimal"
            />
          </label>
          <Input
            className="w-40"
            type="date"
            value={draft.effectiveFrom}
            onChange={(e) =>
              setDraft({ ...draft, effectiveFrom: e.target.value })
            }
            aria-label={t("codes.effectiveFrom")}
          />
          <Input
            className="w-48"
            value={draft.note}
            onChange={(e) => setDraft({ ...draft, note: e.target.value })}
            placeholder={t("codes.note")}
            aria-label={t("codes.note")}
          />
          {confirmingRevoke ? null : (
            <Button variant="outline" size="sm" onClick={save}>
              {t("common.save")}
            </Button>
          )}
          <Button
            size="sm"
            variant="ghost"
            onClick={() =>
              confirmingRevoke ? setConfirmingRevoke(false) : setDraft(null)
            }
          >
            {t("common.cancel")}
          </Button>
        </div>
      ) : null}
      {draft && confirmingRevoke ? (
        <div
          role="alert"
          className="flex flex-col gap-2 rounded-md border border-destructive/40 bg-destructive/5 p-2"
        >
          <p
            className="text-sm"
            data-testid={`rate-signoff-confirm-${code.code}`}
          >
            {dropsToDraft
              ? t("codes.rateRevokeConfirmDraft", { code: code.code })
              : t("codes.rateRevokeConfirmOnly", { code: code.code })}
          </p>
          <div className="flex gap-2">
            <Button variant="destructive" size="sm" onClick={save}>
              {t("codes.saveRateAndRevoke")}
            </Button>
            <Button
              size="sm"
              variant="ghost"
              onClick={() => setConfirmingRevoke(false)}
            >
              {t("common.cancel")}
            </Button>
          </div>
        </div>
      ) : null}
      {rates.length === 0 ? (
        <p className="text-sm text-muted-foreground">{t("common.empty")}</p>
      ) : (
        <ul className="text-sm">
          {rates.map((r) => (
            <li key={r.id} className="flex gap-3 py-0.5">
              <span className="font-mono">{(r.rateBps / 100).toFixed(2)}%</span>
              <span>{r.effectiveFrom}</span>
              <span className="text-muted-foreground">
                {r.effectiveTo ?? "…"}
              </span>
              {r.note ? (
                <span className="text-muted-foreground">{r.note}</span>
              ) : null}
              {code.status === "DRAFT" && abilities.canDeleteRate ? (
                <Button
                  size="sm"
                  variant="ghost"
                  className="ms-auto"
                  loading={deletingRateId === r.id}
                  aria-label={t("codes.deleteRate", {
                    rate: `${(r.rateBps / 100).toFixed(2)}%`,
                  })}
                  data-testid={`delete-rate-${r.id}`}
                  onClick={async () => {
                    setError(null)
                    setDeletingRateId(r.id)
                    try {
                      await remove.mutateAsync({
                        orgId,
                        codeId: code.id,
                        rateId: r.id,
                      })
                    } catch (e) {
                      setError(parseApiError(e).message || null)
                    } finally {
                      setDeletingRateId(null)
                    }
                  }}
                >
                  {t("common.delete")}
                </Button>
              ) : null}
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

export function TaxCodesTab({ orgId }: { orgId: string }) {
  const { t, i18n } = useTranslation("tax")
  const labels = useTaxLabels()
  const abilities = useTaxAbilities(orgId)
  const { codes } = useTaxCodes(orgId)
  const mutations = useTaxCodeMutations(orgId)
  const [draft, setDraft] = useState<Draft | null>(null)
  const [ratesFor, setRatesFor] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  const run = (fn: () => Promise<unknown>) => async () => {
    setError(null)
    try {
      await fn()
    } catch (e) {
      setError(parseApiError(e).message || null)
    }
  }

  const save = async () => {
    if (!draft) return
    setError(null)
    if (
      !draft.nameEn.trim() ||
      !draft.nameAr.trim() ||
      (!draft.id && !draft.code.trim())
    ) {
      return setError(t("codes.invalid", "Fill code and both names"))
    }
    try {
      if (draft.id) {
        await mutations.update.mutateAsync({
          orgId,
          codeId: draft.id,
          data: {
            ...taxNamePayload(draft.nameEn, draft.nameAr),
            recoverable: draft.recoverable,
            sourceRef: draft.sourceRef || null,
          },
        })
      } else {
        await mutations.create.mutateAsync({
          orgId,
          data: {
            code: draft.code.trim(),
            ...taxNamePayload(draft.nameEn, draft.nameAr),
            kind: draft.kind as (typeof KINDS)[number],
            direction: draft.direction as (typeof DIRECTIONS)[number],
            behavior: draft.behavior as (typeof BEHAVIORS)[number],
            withholdingBase:
              draft.behavior === "WITHHELD"
                ? (draft.withholdingBase as (typeof BASES)[number])
                : undefined,
            recoverable: draft.recoverable,
            sourceRef: draft.sourceRef || undefined,
          },
        })
      }
      setDraft(null)
    } catch (e) {
      setError(parseApiError(e).message || null)
    }
  }

  const selectCls = "h-9 rounded-md border bg-background px-2 text-sm"

  return (
    <div className="flex flex-col gap-4" data-testid="tax-codes-tab">
      <div className="flex items-start justify-between gap-3">
        <h2 className="text-lg font-semibold text-foreground">
          {t("codes.title")}
        </h2>
        {abilities.canCreate ? (
          <Button variant="outline" onClick={() => setDraft(EMPTY)}>
            {t("codes.new")}
          </Button>
        ) : null}
      </div>
      {error ? <p className="text-sm text-destructive">{error}</p> : null}

      {draft ? (
        <div
          className="flex flex-wrap items-end gap-2 rounded-md border p-3"
          data-testid="tax-code-form"
        >
          {!draft.id ? (
            <Input
              className="w-32"
              value={draft.code}
              onChange={(e) => setDraft({ ...draft, code: e.target.value })}
              placeholder={t("common.code")}
              aria-label={t("common.code")}
            />
          ) : null}
          <Input
            className="w-48"
            value={draft.nameEn}
            onChange={(e) => setDraft({ ...draft, nameEn: e.target.value })}
            placeholder={t("common.nameEn")}
            aria-label={t("common.nameEn")}
          />
          <Input
            className="w-48"
            value={draft.nameAr}
            onChange={(e) => setDraft({ ...draft, nameAr: e.target.value })}
            placeholder={t("common.nameAr")}
            aria-label={t("common.nameAr")}
            dir="rtl"
          />
          {!draft.id ? (
            <>
              <select
                className={selectCls}
                value={draft.kind}
                onChange={(e) => setDraft({ ...draft, kind: e.target.value })}
                aria-label={t("codes.kind")}
              >
                {KINDS.map((k) => (
                  <option key={k} value={k}>
                    {labels.kinds[k]}
                  </option>
                ))}
              </select>
              <select
                className={selectCls}
                value={draft.direction}
                onChange={(e) =>
                  setDraft({ ...draft, direction: e.target.value })
                }
                aria-label={t("codes.direction")}
              >
                {DIRECTIONS.map((d) => (
                  <option key={d} value={d}>
                    {labels.directions[d]}
                  </option>
                ))}
              </select>
              <select
                className={selectCls}
                value={draft.behavior}
                onChange={(e) =>
                  setDraft({ ...draft, behavior: e.target.value })
                }
                aria-label={t("codes.behavior")}
              >
                {BEHAVIORS.map((b) => (
                  <option key={b} value={b}>
                    {labels.behaviors[b]}
                  </option>
                ))}
              </select>
              {draft.behavior === "WITHHELD" ? (
                <select
                  className={selectCls}
                  value={draft.withholdingBase}
                  onChange={(e) =>
                    setDraft({ ...draft, withholdingBase: e.target.value })
                  }
                  aria-label={t("codes.withholdingBase")}
                >
                  {BASES.map((b) => (
                    <option key={b} value={b}>
                      {labels.withholdingBases[b]}
                    </option>
                  ))}
                </select>
              ) : null}
            </>
          ) : null}
          <label className="flex items-center gap-1.5 text-sm">
            <input
              type="checkbox"
              checked={draft.recoverable}
              onChange={(e) =>
                setDraft({ ...draft, recoverable: e.target.checked })
              }
            />
            {t("codes.recoverable")}
          </label>
          <Input
            className="w-40"
            value={draft.sourceRef}
            onChange={(e) => setDraft({ ...draft, sourceRef: e.target.value })}
            placeholder={t("codes.sourceRef")}
            aria-label={t("codes.sourceRef")}
          />
          <Button variant="outline" onClick={save}>
            {t("common.save")}
          </Button>
          <Button variant="ghost" onClick={() => setDraft(null)}>
            {t("common.cancel")}
          </Button>
        </div>
      ) : null}

      {codes.length === 0 ? (
        <p className="text-sm text-muted-foreground">{t("common.empty")}</p>
      ) : (
        <ul className="flex flex-col gap-2">
          {codes.map((code) => (
            <li
              key={code.id}
              className="rounded-md border p-3"
              data-testid={`tax-code-${code.code}`}
            >
              <div className="flex flex-wrap items-center gap-3">
                <span className="font-mono text-sm">{code.code}</span>
                <span className="text-sm font-medium">
                  {taxDisplayName(code, i18n.language)}
                </span>
                <span className="text-xs text-muted-foreground">
                  {labels.kinds[code.kind]}
                </span>
                <span className="text-xs text-muted-foreground">
                  {labels.directions[code.direction]}
                </span>
                <StatusBadge status={code.status} />
                <span className="ms-auto flex gap-1.5">
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() =>
                      setRatesFor(ratesFor === code.id ? null : code.id)
                    }
                  >
                    {t("codes.rates")}
                  </Button>
                  {abilities.canUpdate ? (
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() =>
                        setDraft({
                          id: code.id,
                          code: code.code,
                          nameEn: code.nameEn,
                          nameAr: taxNameArDraft(code),
                          kind: code.kind,
                          direction: code.direction,
                          behavior: code.behavior,
                          withholdingBase: code.withholdingBase ?? "NET",
                          recoverable: code.recoverable,
                          sourceRef: code.sourceRef ?? "",
                        })
                      }
                    >
                      {t("codes.edit")}
                    </Button>
                  ) : null}
                  {abilities.canSignoff &&
                  code.status === "DRAFT" &&
                  !code.signedOffAt ? (
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={run(() =>
                        mutations.signoff.mutateAsync({
                          orgId,
                          codeId: code.id,
                        })
                      )}
                    >
                      {t("common.signoff")}
                    </Button>
                  ) : null}
                  {abilities.canUpdate && code.status !== "ACTIVE" ? (
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={run(() =>
                        mutations.activate.mutateAsync({
                          orgId,
                          codeId: code.id,
                        })
                      )}
                    >
                      {t("common.activate")}
                    </Button>
                  ) : null}
                  {abilities.canUpdate && code.status === "ACTIVE" ? (
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={run(() =>
                        mutations.deactivate.mutateAsync({
                          orgId,
                          codeId: code.id,
                        })
                      )}
                    >
                      {t("common.deactivate")}
                    </Button>
                  ) : null}
                  {abilities.canDelete && code.status === "DRAFT" ? (
                    <Button
                      size="sm"
                      variant="destructive"
                      title={t("codes.deleteDraftOnly")}
                      onClick={run(() =>
                        mutations.remove.mutateAsync({ orgId, codeId: code.id })
                      )}
                    >
                      {t("common.delete")}
                    </Button>
                  ) : null}
                </span>
              </div>
              {ratesFor === code.id ? (
                <div className="mt-3">
                  <RatesPanel orgId={orgId} code={code} />
                </div>
              ) : null}
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
