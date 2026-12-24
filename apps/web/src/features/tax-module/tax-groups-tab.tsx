import { useState } from "react"
import { useTranslation } from "react-i18next"
import { taxDisplayName, taxNameArDraft, taxNamePayload } from "./tax-name"
import { parseApiError } from "@workspace/ui/lib/api-error"
import { Button } from "@workspace/ui/components/button"
import { Input } from "@workspace/ui/components/input"

import {
  useTaxAbilities,
  useTaxCodes,
  useTaxGroupMutations,
  useTaxGroups,
} from "./tax-api"

type Draft = {
  id: string | null
  code: string
  nameEn: string
  nameAr: string
  members: string[]
  base: string
}

const EMPTY: Draft = {
  id: null,
  code: "",
  nameEn: "",
  nameAr: "",
  members: [],
  base: "NET",
}

export function TaxGroupsTab({ orgId }: { orgId: string }) {
  const { t, i18n } = useTranslation("tax")
  const abilities = useTaxAbilities(orgId)
  const { groups } = useTaxGroups(orgId)
  const { codes } = useTaxCodes(orgId)
  const mutations = useTaxGroupMutations(orgId)
  const [draft, setDraft] = useState<Draft | null>(null)
  const [error, setError] = useState<string | null>(null)

  const codeName = (id: string) => {
    const c = codes.find((x) => x.id === id)
    return c ? c.code : id.slice(0, 8)
  }

  const run = (fn: () => Promise<unknown>) => async () => {
    setError(null)
    try {
      await fn()
    } catch (e) {
      setError(parseApiError(e).message || null)
    }
  }

  const toggleMember = (id: string) => {
    if (!draft) return
    const members = draft.members.includes(id)
      ? draft.members.filter((m) => m !== id)
      : [...draft.members, id]
    setDraft({ ...draft, members })
  }

  const save = async () => {
    if (!draft) return
    setError(null)
    if (
      !draft.nameEn.trim() ||
      !draft.nameAr.trim() ||
      (!draft.id && !draft.code.trim()) ||
      draft.members.length === 0
    ) {
      return setError(t("groups.invalid"))
    }
    const members = draft.members.map((taxCodeId) => ({
      taxCodeId,
      base: draft.base as "NET" | "NET_PLUS_PREVIOUS",
    }))
    try {
      if (draft.id) {
        await mutations.update.mutateAsync({
          orgId,
          groupId: draft.id,
          data: {
            ...taxNamePayload(draft.nameEn, draft.nameAr),
            members,
          },
        })
      } else {
        await mutations.create.mutateAsync({
          orgId,
          data: {
            code: draft.code.trim(),
            ...taxNamePayload(draft.nameEn, draft.nameAr),
            members,
          },
        })
      }
      setDraft(null)
    } catch (e) {
      setError(parseApiError(e).message || null)
    }
  }

  return (
    <div className="flex flex-col gap-4" data-testid="tax-groups-tab">
      <div className="flex items-start justify-between gap-3">
        <h2 className="text-lg font-semibold text-foreground">
          {t("groups.title")}
        </h2>
        {abilities.canCreate ? (
          <Button variant="outline" onClick={() => setDraft(EMPTY)}>
            {t("groups.new")}
          </Button>
        ) : null}
      </div>
      {error ? <p className="text-sm text-destructive">{error}</p> : null}

      {draft ? (
        <div
          className="flex flex-col gap-2 rounded-md border p-3"
          data-testid="tax-group-form"
        >
          <div className="flex flex-wrap items-end gap-2">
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
          </div>
          <div className="flex flex-col gap-1">
            <p className="text-sm text-muted-foreground">
              {t("groups.membersHint")}
            </p>
            <div className="flex flex-wrap gap-3">
              {codes.map((c) => (
                <label key={c.id} className="flex items-center gap-1.5 text-sm">
                  <input
                    type="checkbox"
                    checked={draft.members.includes(c.id)}
                    onChange={() => toggleMember(c.id)}
                  />
                  {c.code} · {taxDisplayName(c, i18n.language)}
                </label>
              ))}
            </div>
            <select
              className="h-9 w-64 rounded-md border bg-background px-2 text-sm"
              value={draft.base}
              onChange={(e) => setDraft({ ...draft, base: e.target.value })}
              aria-label={t("groups.base")}
            >
              <option value="NET">{t("groups.bases.NET")}</option>
              <option value="NET_PLUS_PREVIOUS">
                {t("groups.bases.NET_PLUS_PREVIOUS")}
              </option>
            </select>
          </div>
          <div className="flex gap-2">
            <Button variant="outline" onClick={save}>
              {t("common.save")}
            </Button>
            <Button variant="ghost" onClick={() => setDraft(null)}>
              {t("common.cancel")}
            </Button>
          </div>
        </div>
      ) : null}

      {groups.length === 0 ? (
        <p className="text-sm text-muted-foreground">{t("common.empty")}</p>
      ) : (
        <ul className="flex flex-col gap-2">
          {groups.map((g) => (
            <li
              key={g.id}
              className="rounded-md border p-3"
              data-testid={`tax-group-${g.code}`}
            >
              <div className="flex flex-wrap items-center gap-3">
                <span className="font-mono text-sm">{g.code}</span>
                <span className="text-sm font-medium">
                  {taxDisplayName(g, i18n.language)}
                </span>
                <span className="text-xs text-muted-foreground">
                  {g.members.map((m) => codeName(m.taxCodeId)).join(" + ")}
                </span>
                <span className="ms-auto flex gap-1.5">
                  {abilities.canUpdate && g.status === "DRAFT" ? (
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() =>
                        setDraft({
                          id: g.id,
                          code: g.code,
                          nameEn: g.nameEn,
                          nameAr: taxNameArDraft(g),
                          members: g.members.map((m) => m.taxCodeId),
                          base: g.members[0]?.base ?? "NET",
                        })
                      }
                    >
                      {t("codes.edit")}
                    </Button>
                  ) : null}
                  {abilities.canUpdate && g.status !== "ACTIVE" ? (
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={run(() =>
                        mutations.activate.mutateAsync({ orgId, groupId: g.id })
                      )}
                    >
                      {t("common.activate")}
                    </Button>
                  ) : null}
                  {abilities.canUpdate && g.status === "ACTIVE" ? (
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={run(() =>
                        mutations.deactivate.mutateAsync({
                          orgId,
                          groupId: g.id,
                        })
                      )}
                    >
                      {t("common.deactivate")}
                    </Button>
                  ) : null}
                  {abilities.canDelete && g.status === "DRAFT" ? (
                    <Button
                      size="sm"
                      variant="destructive"
                      title={t("groups.deleteDraftOnly")}
                      onClick={run(() =>
                        mutations.remove.mutateAsync({ orgId, groupId: g.id })
                      )}
                    >
                      {t("common.delete")}
                    </Button>
                  ) : null}
                </span>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
