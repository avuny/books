import { useState } from "react"
import { useTranslation } from "react-i18next"

import { Button } from "@workspace/ui/components/button"
import { Checkbox } from "@workspace/ui/components/checkbox"
import { Label } from "@workspace/ui/components/label"

import type { CatalogModule } from "./catalog"
import { selectable } from "./catalog"

type Props = {
  catalog: CatalogModule[]
  saved: string[]
  readOnly: boolean
  busy: boolean
  onSave: (keys: string[]) => void
}

/** Which catalog modules this application may use at all (the allow-list). */
export function ModuleAllowList({
  catalog,
  saved,
  readOnly,
  busy,
  onSave,
}: Props) {
  const { t } = useTranslation("platform-admin")
  const [picked, setPicked] = useState<string[]>(saved)
  const dirty =
    picked.length !== saved.length || picked.some((k) => !saved.includes(k))
  // Keep modules already on the version visible even when retired in code.
  const rows = catalog.filter(
    (m) => saved.includes(m.key) || selectable([m]).length > 0
  )

  const toggle = (key: string, on: boolean) =>
    setPicked((p) => (on ? [...p, key] : p.filter((k) => k !== key)))

  return (
    <section className="space-y-3" aria-labelledby="ba-allow-title">
      <div>
        <h2
          id="ba-allow-title"
          className="text-base font-semibold text-foreground"
        >
          {t("businessApplications.allowList.title")}
        </h2>
        <p className="text-sm text-muted-foreground">
          {t("businessApplications.allowList.hint")}
        </p>
      </div>
      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
        {rows.map((m) => (
          <div
            key={m.key}
            className="flex items-start gap-2 rounded-md border p-2"
          >
            <Checkbox
              id={`ba-allow-${m.key}`}
              checked={picked.includes(m.key)}
              disabled={readOnly}
              onCheckedChange={(v) => toggle(m.key, v === true)}
            />
            <Label
              htmlFor={`ba-allow-${m.key}`}
              className="flex flex-col items-start gap-0.5"
            >
              <span>{m.label.en}</span>
              <span className="font-mono text-xs text-muted-foreground">
                {m.key}
              </span>
            </Label>
          </div>
        ))}
      </div>
      {!readOnly && (
        <Button
          size="sm"
          disabled={!dirty || busy}
          onClick={() => onSave(picked)}
        >
          {t("businessApplications.allowList.save")}
        </Button>
      )}
    </section>
  )
}
