import { useState } from "react"
import { useTranslation } from "react-i18next"
import { parseApiError } from "@workspace/ui/lib/api-error"
import { Button } from "@workspace/ui/components/button"
import { Input } from "@workspace/ui/components/input"

import {
  useTaxAbilities,
  useTaxClasses,
  useTaxCodes,
  useTaxGroups,
  useTaxRuleMutations,
  useTaxRules,
} from "./tax-api"
import { useTaxLabels } from "./labels"
import {
  RULE_DIRECTION_DEFAULT,
  ruleDirectionChoices,
  ruleDirectionPayload,
  ruleDirectionValue,
  type RuleDirectionValue,
} from "./tax-rule-direction"
import type { TaxRule } from "./types"

type Draft = {
  id: string | null
  priority: string
  effectiveFrom: string
  direction: RuleDirectionValue
  itemClassId: string
  partyClassId: string
  resultType: "code" | "group"
  resultId: string
}

const EMPTY: Draft = {
  id: null,
  priority: "10",
  effectiveFrom: "",
  direction: RULE_DIRECTION_DEFAULT,
  itemClassId: "",
  partyClassId: "",
  resultType: "code",
  resultId: "",
}

export function TaxRulesTab({ orgId }: { orgId: string }) {
  const { t } = useTranslation("tax")
  const labels = useTaxLabels()
  const abilities = useTaxAbilities(orgId)
  const { rules } = useTaxRules(orgId)
  const { codes } = useTaxCodes(orgId)
  const { groups } = useTaxGroups(orgId)
  const { classes } = useTaxClasses(orgId)
  const mutations = useTaxRuleMutations(orgId)
  const [draft, setDraft] = useState<Draft | null>(null)
  const [error, setError] = useState<string | null>(null)

  const codeName = (id: string | null) =>
    codes.find((c) => c.id === id)?.code ?? "-"
  const groupName = (id: string | null) =>
    groups.find((g) => g.id === id)?.code ?? "-"
  const className = (id: string | null) =>
    classes.find((c) => c.id === id)?.code ?? t("rules.anyClass")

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
    const priority = Number(draft.priority)
    if (
      !Number.isInteger(priority) ||
      priority < 0 ||
      !draft.effectiveFrom ||
      !draft.resultId
    ) {
      return setError(t("rules.invalid"))
    }
    const body = {
      priority,
      effectiveFrom: draft.effectiveFrom,
      direction: ruleDirectionPayload(draft.direction),
      itemClassId: draft.itemClassId || null,
      partyClassId: draft.partyClassId || null,
      resultTaxCodeId: draft.resultType === "code" ? draft.resultId : null,
      resultTaxGroupId: draft.resultType === "group" ? draft.resultId : null,
    }
    try {
      if (draft.id)
        await mutations.update.mutateAsync({
          orgId,
          ruleId: draft.id,
          data: body,
        })
      else await mutations.create.mutateAsync({ orgId, data: body })
      setDraft(null)
    } catch (e) {
      setError(parseApiError(e).message || null)
    }
  }

  const edit = (r: TaxRule) =>
    setDraft({
      id: r.id,
      priority: String(r.priority),
      effectiveFrom: r.effectiveFrom,
      direction: ruleDirectionValue(r.direction),
      itemClassId: r.itemClassId ?? "",
      partyClassId: r.partyClassId ?? "",
      resultType: r.resultTaxGroupId ? "group" : "code",
      resultId: r.resultTaxGroupId ?? r.resultTaxCodeId ?? "",
    })

  const selectCls = "h-9 rounded-md border bg-background px-2 text-sm"
  const itemClasses = classes.filter((c) => c.kind === "ITEM")
  const partyClasses = classes.filter((c) => c.kind === "PARTY")

  return (
    <div className="flex flex-col gap-4" data-testid="tax-rules-tab">
      <div className="flex items-start justify-between gap-3">
        <h2 className="text-lg font-semibold text-foreground">
          {t("rules.title")}
        </h2>
        {abilities.canCreate ? (
          <Button variant="outline" onClick={() => setDraft(EMPTY)}>
            {t("rules.new")}
          </Button>
        ) : null}
      </div>
      {error ? <p className="text-sm text-destructive">{error}</p> : null}

      {draft ? (
        <div
          className="flex flex-wrap items-end gap-2 rounded-md border p-3"
          data-testid="tax-rule-form"
        >
          <Input
            className="w-24"
            value={draft.priority}
            onChange={(e) => setDraft({ ...draft, priority: e.target.value })}
            placeholder={t("rules.priority")}
            aria-label={t("rules.priority")}
            inputMode="numeric"
          />
          <Input
            className="w-40"
            type="date"
            value={draft.effectiveFrom}
            onChange={(e) =>
              setDraft({ ...draft, effectiveFrom: e.target.value })
            }
            aria-label={t("rules.effectiveFrom")}
          />
          <select
            className={selectCls}
            value={draft.direction}
            onChange={(e) =>
              setDraft({
                ...draft,
                direction: e.target.value as RuleDirectionValue,
              })
            }
            aria-label={t("rules.direction")}
          >
            {ruleDirectionChoices(draft.id ? draft.direction : null).map(
              (d) => (
                <option key={d || "all"} value={d}>
                  {d === ""
                    ? t("rules.allDirections")
                    : d === "BOTH"
                      ? t("rules.bothInert")
                      : labels.directions[d]}
                </option>
              )
            )}
          </select>
          <select
            className={selectCls}
            value={draft.itemClassId}
            onChange={(e) =>
              setDraft({ ...draft, itemClassId: e.target.value })
            }
            aria-label={t("rules.itemClass")}
          >
            <option value="">{t("rules.anyClass")}</option>
            {itemClasses.map((c) => (
              <option key={c.id} value={c.id}>
                {c.code}
              </option>
            ))}
          </select>
          <select
            className={selectCls}
            value={draft.partyClassId}
            onChange={(e) =>
              setDraft({ ...draft, partyClassId: e.target.value })
            }
            aria-label={t("rules.partyClass")}
          >
            <option value="">{t("rules.anyClass")}</option>
            {partyClasses.map((c) => (
              <option key={c.id} value={c.id}>
                {c.code}
              </option>
            ))}
          </select>
          <select
            className={selectCls}
            value={draft.resultType}
            onChange={(e) =>
              setDraft({
                ...draft,
                resultType: e.target.value as "code" | "group",
                resultId: "",
              })
            }
            aria-label={t("rules.result")}
          >
            <option value="code">{t("rules.resultCode")}</option>
            <option value="group">{t("rules.resultGroup")}</option>
          </select>
          <select
            className={selectCls}
            value={draft.resultId}
            onChange={(e) => setDraft({ ...draft, resultId: e.target.value })}
            aria-label={
              draft.resultType === "code"
                ? t("rules.resultCode")
                : t("rules.resultGroup")
            }
          >
            <option value="">-</option>
            {(draft.resultType === "code" ? codes : groups).map((x) => (
              <option key={x.id} value={x.id}>
                {x.code}
              </option>
            ))}
          </select>
          <Button variant="outline" onClick={save}>
            {t("common.save")}
          </Button>
          <Button variant="ghost" onClick={() => setDraft(null)}>
            {t("common.cancel")}
          </Button>
        </div>
      ) : null}

      {rules.length === 0 ? (
        <p className="text-sm text-muted-foreground">{t("common.empty")}</p>
      ) : (
        <ul className="flex flex-col gap-2">
          {rules.map((r) => (
            <li
              key={r.id}
              className="flex flex-wrap items-center gap-3 rounded-md border p-3"
              data-testid={`tax-rule-${r.id}`}
            >
              <span className="font-mono text-sm">#{r.priority}</span>
              <span className="text-sm">{r.effectiveFrom}</span>
              <span className="text-xs text-muted-foreground">
                {r.direction === null
                  ? t("rules.allDirections")
                  : r.direction === "BOTH"
                    ? t("rules.bothInert")
                    : labels.directions[r.direction]}
              </span>
              <span className="text-xs text-muted-foreground">
                {className(r.itemClassId)} / {className(r.partyClassId)}
              </span>
              <span className="text-xs">
                {r.resultTaxGroupId
                  ? `${t("rules.resultGroup")}: ${groupName(r.resultTaxGroupId)}`
                  : `${t("rules.resultCode")}: ${codeName(r.resultTaxCodeId)}`}
              </span>
              <span className="ms-auto flex gap-1.5">
                {abilities.canUpdate ? (
                  <Button size="sm" variant="outline" onClick={() => edit(r)}>
                    {t("codes.edit")}
                  </Button>
                ) : null}
                {abilities.canDelete ? (
                  <Button
                    size="sm"
                    variant="destructive"
                    onClick={run(() =>
                      mutations.remove.mutateAsync({ orgId, ruleId: r.id })
                    )}
                  >
                    {t("common.delete")}
                  </Button>
                ) : null}
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
