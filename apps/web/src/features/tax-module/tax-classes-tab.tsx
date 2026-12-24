import { useState } from "react"
import { useTranslation } from "react-i18next"
import { parseApiError } from "@workspace/ui/lib/api-error"
import { Button } from "@workspace/ui/components/button"
import { Input } from "@workspace/ui/components/input"

import { useTaxLabels } from "./labels"
import { taxDisplayName, taxNameArDraft, taxNamePayload } from "./tax-name"
import { useTaxAbilities, useTaxClassMutations, useTaxClasses } from "./tax-api"

type Draft = {
  id: string | null
  kind: string
  code: string
  nameEn: string
  nameAr: string
}
const EMPTY: Draft = {
  id: null,
  kind: "ITEM",
  code: "",
  nameEn: "",
  nameAr: "",
}

export function TaxClassesTab({ orgId }: { orgId: string }) {
  const { t, i18n } = useTranslation("tax")
  const labels = useTaxLabels()
  const abilities = useTaxAbilities(orgId)
  const { classes } = useTaxClasses(orgId)
  const mutations = useTaxClassMutations(orgId)
  const [draft, setDraft] = useState<Draft | null>(null)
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
      return setError(t("classes.invalid"))
    }
    try {
      if (draft.id) {
        await mutations.update.mutateAsync({
          orgId,
          classId: draft.id,
          data: taxNamePayload(draft.nameEn, draft.nameAr),
        })
      } else {
        await mutations.create.mutateAsync({
          orgId,
          data: {
            kind: draft.kind as "ITEM" | "PARTY",
            code: draft.code.trim(),
            ...taxNamePayload(draft.nameEn, draft.nameAr),
          },
        })
      }
      setDraft(null)
    } catch (e) {
      setError(parseApiError(e).message || null)
    }
  }

  return (
    <div className="flex flex-col gap-4" data-testid="tax-classes-tab">
      <div className="flex items-start justify-between gap-3">
        <h2 className="text-lg font-semibold text-foreground">
          {t("classes.title")}
        </h2>
        {abilities.canCreate ? (
          <Button variant="outline" onClick={() => setDraft(EMPTY)}>
            {t("classes.new")}
          </Button>
        ) : null}
      </div>
      {error ? <p className="text-sm text-destructive">{error}</p> : null}

      {draft ? (
        <div
          className="flex flex-wrap items-end gap-2 rounded-md border p-3"
          data-testid="tax-class-form"
        >
          {!draft.id ? (
            <select
              className="h-9 rounded-md border bg-background px-2 text-sm"
              value={draft.kind}
              onChange={(e) => setDraft({ ...draft, kind: e.target.value })}
              aria-label={t("classes.kind")}
            >
              <option value="ITEM">{labels.classKinds.ITEM}</option>
              <option value="PARTY">{labels.classKinds.PARTY}</option>
            </select>
          ) : null}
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
          <Button variant="outline" onClick={save}>
            {t("common.save")}
          </Button>
          <Button variant="ghost" onClick={() => setDraft(null)}>
            {t("common.cancel")}
          </Button>
        </div>
      ) : null}

      {classes.length === 0 ? (
        <p className="text-sm text-muted-foreground">{t("common.empty")}</p>
      ) : (
        <ul className="flex flex-col gap-2">
          {classes.map((c) => (
            <li
              key={c.id}
              className="flex flex-wrap items-center gap-3 rounded-md border p-3"
              data-testid={`tax-class-${c.code}`}
            >
              <span className="font-mono text-sm">{c.code}</span>
              <span className="text-sm font-medium">
                {taxDisplayName(c, i18n.language)}
              </span>
              <span className="text-xs text-muted-foreground">
                {labels.classKinds[c.kind]}
              </span>
              <span className="ms-auto flex gap-1.5">
                {abilities.canUpdate ? (
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() =>
                      setDraft({
                        id: c.id,
                        kind: c.kind,
                        code: c.code,
                        nameEn: c.nameEn,
                        nameAr: taxNameArDraft(c),
                      })
                    }
                  >
                    {t("codes.edit")}
                  </Button>
                ) : null}
                {abilities.canDelete ? (
                  <Button
                    size="sm"
                    variant="destructive"
                    onClick={run(() =>
                      mutations.remove.mutateAsync({ orgId, classId: c.id })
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
