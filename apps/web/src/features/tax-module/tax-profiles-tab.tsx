import { useState } from "react"
import { useTranslation } from "react-i18next"
import { parseApiError } from "@workspace/ui/lib/api-error"
import { Button } from "@workspace/ui/components/button"
import { Input } from "@workspace/ui/components/input"
import { AsyncCombobox } from "@workspace/ui/blocks/form"

import { usePartyOptions } from "@/features/party-module/options"
import { useAsyncComboboxCopy } from "@/features/lib/options/use-async-combobox-copy"
import {
  useTaxAbilities,
  useTaxClasses,
  useTaxPartyProfileMutations,
  useTaxPartyProfiles,
} from "./tax-api"

type Draft = {
  id: string | null
  partyType: "CUSTOMER" | "VENDOR"
  partyId: string
  registrationNumber: string
  taxOffice: string
  partyClassId: string
  withholdingApplies: boolean
}

const EMPTY: Draft = {
  id: null,
  partyType: "CUSTOMER",
  partyId: "",
  registrationNumber: "",
  taxOffice: "",
  partyClassId: "",
  withholdingApplies: false,
}

export function TaxProfilesTab({ orgId }: { orgId: string }) {
  const { t } = useTranslation("tax")
  const comboboxCopy = useAsyncComboboxCopy()
  const abilities = useTaxAbilities(orgId)
  const { profiles } = useTaxPartyProfiles(orgId)
  const { classes } = useTaxClasses(orgId)
  const mutations = useTaxPartyProfileMutations(orgId)
  const [draft, setDraft] = useState<Draft | null>(null)
  const [error, setError] = useState<string | null>(null)
  const partySource = usePartyOptions(orgId, draft?.partyType ?? "CUSTOMER")

  const className = (id: string | null) =>
    classes.find((c) => c.id === id)?.code ?? "-"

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
    if (!draft.partyId) return setError(t("profiles.invalid"))
    try {
      await mutations.upsert.mutateAsync({
        orgId,
        data: {
          partyId: draft.partyId,
          registrationNumber: draft.registrationNumber || null,
          taxOffice: draft.taxOffice || null,
          partyClassId: draft.partyClassId || null,
          withholdingApplies: draft.withholdingApplies,
        },
      })
      setDraft(null)
    } catch (e) {
      setError(parseApiError(e).message || null)
    }
  }

  return (
    <div className="flex flex-col gap-4" data-testid="tax-profiles-tab">
      <div className="flex items-start justify-between gap-3">
        <h2 className="text-lg font-semibold text-foreground">
          {t("profiles.title")}
        </h2>
        {abilities.canCreate ? (
          <Button variant="outline" onClick={() => setDraft(EMPTY)}>
            {t("profiles.new")}
          </Button>
        ) : null}
      </div>
      {error ? <p className="text-sm text-destructive">{error}</p> : null}

      {draft ? (
        <div
          className="flex flex-wrap items-end gap-2 rounded-md border p-3"
          data-testid="tax-profile-form"
        >
          <select
            className="h-9 rounded-md border bg-background px-2 text-sm"
            value={draft.partyType}
            onChange={(e) =>
              setDraft({
                ...draft,
                partyType: e.target.value as "CUSTOMER" | "VENDOR",
                partyId: "",
              })
            }
            aria-label={t("profiles.partyType")}
          >
            <option value="CUSTOMER">
              {t("profiles.partyTypes.CUSTOMER")}
            </option>
            <option value="VENDOR">{t("profiles.partyTypes.VENDOR")}</option>
          </select>
          <div className="w-64">
            <AsyncCombobox
              value={draft.partyId}
              onValueChange={(v) => setDraft({ ...draft, partyId: v ?? "" })}
              source={partySource}
              copy={comboboxCopy}
              placeholder={t("profiles.partyId")}
            />
          </div>
          <Input
            className="w-44"
            value={draft.registrationNumber}
            onChange={(e) =>
              setDraft({ ...draft, registrationNumber: e.target.value })
            }
            placeholder={t("profiles.registrationNumber")}
            aria-label={t("profiles.registrationNumber")}
          />
          <Input
            className="w-44"
            value={draft.taxOffice}
            onChange={(e) => setDraft({ ...draft, taxOffice: e.target.value })}
            placeholder={t("profiles.taxOffice")}
            aria-label={t("profiles.taxOffice")}
          />
          <select
            className="h-9 rounded-md border bg-background px-2 text-sm"
            value={draft.partyClassId}
            onChange={(e) =>
              setDraft({ ...draft, partyClassId: e.target.value })
            }
            aria-label={t("profiles.partyClass")}
          >
            <option value="">-</option>
            {classes
              .filter((c) => c.kind === "PARTY")
              .map((c) => (
                <option key={c.id} value={c.id}>
                  {c.code}
                </option>
              ))}
          </select>
          <label className="flex items-center gap-1.5 text-sm">
            <input
              type="checkbox"
              checked={draft.withholdingApplies}
              onChange={(e) =>
                setDraft({ ...draft, withholdingApplies: e.target.checked })
              }
            />
            {t("profiles.withholdingApplies")}
          </label>
          <Button variant="outline" onClick={save}>
            {t("common.save")}
          </Button>
          <Button variant="ghost" onClick={() => setDraft(null)}>
            {t("common.cancel")}
          </Button>
        </div>
      ) : null}

      {profiles.length === 0 ? (
        <p className="text-sm text-muted-foreground">{t("common.empty")}</p>
      ) : (
        <ul className="flex flex-col gap-2">
          {profiles.map((p) => (
            <li
              key={p.id}
              className="flex flex-wrap items-center gap-3 rounded-md border p-3"
              data-testid={`tax-profile-${p.id}`}
            >
              <span className="font-mono text-xs">{p.partyId.slice(0, 8)}</span>
              <span className="text-sm">{p.registrationNumber ?? "-"}</span>
              <span className="text-sm">{p.taxOffice ?? "-"}</span>
              <span className="text-xs text-muted-foreground">
                {className(p.partyClassId)}
              </span>
              {p.withholdingApplies ? (
                <span className="text-xs">
                  {t("profiles.withholdingApplies")}
                </span>
              ) : null}
              <span className="ms-auto flex gap-1.5">
                {abilities.canDelete ? (
                  <Button
                    size="sm"
                    variant="destructive"
                    onClick={run(() =>
                      mutations.remove.mutateAsync({ orgId, profileId: p.id })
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
