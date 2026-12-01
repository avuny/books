import { useState } from "react"
import { useQueryClient } from "@tanstack/react-query"
import { useTranslation } from "react-i18next"
import { parseApiError } from "@workspace/ui/lib/api-error"

import { Button } from "@workspace/ui/components/button"
import { Input } from "@workspace/ui/components/input"

import {
  getPlatformGetCatalogQueryKey,
  usePlatformGetCatalog,
  usePlatformUpdateCatalogModule,
} from "@/api"

type Row = { key: string; label: string; description: string }

function ModuleRow({ row }: { row: Row }) {
  const { t } = useTranslation("platform-admin")
  const queryClient = useQueryClient()
  const save = usePlatformUpdateCatalogModule()
  const [label, setLabel] = useState(row.label)
  const [description, setDescription] = useState(row.description)
  const [error, setError] = useState<string | null>(null)
  const dirty = label !== row.label || description !== row.description

  const onSave = async () => {
    setError(null)
    try {
      await save.mutateAsync({
        moduleKey: row.key,
        data: { label, description },
      })
      await queryClient.invalidateQueries({
        queryKey: getPlatformGetCatalogQueryKey(),
      })
    } catch (e) {
      setError(parseApiError(e).message || t("auth.signIn.genericError"))
    }
  }

  return (
    <div className="space-y-1 rounded-md border p-3">
      <div className="font-mono text-xs text-muted-foreground">{row.key}</div>
      <div className="grid gap-2 md:grid-cols-[1fr_2fr_auto]">
        <Input
          aria-label={t("plans.moduleText.label")}
          value={label}
          onChange={(e) => setLabel(e.target.value)}
        />
        <Input
          aria-label={t("plans.moduleText.description")}
          value={description}
          onChange={(e) => setDescription(e.target.value)}
        />
        <Button
          size="sm"
          disabled={!dirty || label.trim() === "" || save.isPending}
          onClick={onSave}
        >
          {t("plans.moduleText.save")}
        </Button>
      </div>
      {error && <p className="text-xs text-destructive">{error}</p>}
    </div>
  )
}

/** Module name and description shown on pricing and locked-module cards (A3-02). Text only. */
export function ModuleTextEditor() {
  const { t } = useTranslation("platform-admin")
  const modules = usePlatformGetCatalog().data?.data.modules ?? []
  if (modules.length === 0) return null
  return (
    <div className="space-y-3">
      <div>
        <h2 className="text-base font-semibold text-foreground">
          {t("plans.moduleText.title")}
        </h2>
        <p className="text-sm text-muted-foreground">
          {t("plans.moduleText.hint")}
        </p>
      </div>
      {modules.map((m) => (
        <ModuleRow key={`${m.key}:${m.label}:${m.description}`} row={m} />
      ))}
    </div>
  )
}
