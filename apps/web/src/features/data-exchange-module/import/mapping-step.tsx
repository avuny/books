import { useEffect, useState } from "react"
import { useTranslation } from "react-i18next"

import { Alert, AlertDescription } from "@workspace/ui/components/alert"
import { Badge } from "@workspace/ui/components/badge"
import { Button } from "@workspace/ui/components/button"
import { Checkbox } from "@workspace/ui/components/checkbox"
import { Label } from "@workspace/ui/components/label"
import { NativeSelect, NativeSelectOption } from "@workspace/ui/components/native-select"
import { apiErrorMessage, fill } from "@workspace/ui/lib/api-error"
import { DATE_FORMATS, type DataExchangeEntityDto, type ImportAnalysis } from "@avuny/contracts"

import { fetchMappingSuggestion, storeMapping } from "./import-api"
import {
  blockers,
  buildMappingDefinition,
  columnSamples,
  dateState,
  mappableFields,
  picksFromSuggestion,
  type NumberOptions,
  type Picks,
} from "./mapping-model"

type Props = {
  orgId: string
  jobId: string
  entity: DataExchangeEntityDto
  analysis: ImportAnalysis
  onSaved?: () => void
}

export function MappingStep({ orgId, jobId, entity, analysis, onSaved }: Props) {
  const { t } = useTranslation("data-exchange")
  const fields = mappableFields(entity.fields)
  const [picks, setPicks] = useState<Picks>({})
  const [num, setNum] = useState<NumberOptions>({ decimalSeparator: ".", thousands: "," })
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [issues, setIssues] = useState<{ code: string; target?: string }[]>([])
  const [savedVersion, setSavedVersion] = useState<number | null>(null)

  useEffect(() => {
    let live = true
    fetchMappingSuggestion(orgId, jobId)
      .then((s) => live && setPicks(picksFromSuggestion(s, analysis, entity.fields)))
      .catch((e) => live && setError(apiErrorMessage(e, { fallback: t("import.genericError") })))
    return () => {
      live = false
    }
  }, [orgId, jobId, analysis, entity.fields, t])

  const blocked = blockers(picks, entity.fields, analysis)

  const choose = (key: string, column: string) => {
    setSavedVersion(null)
    setPicks((p) => {
      if (!column) {
        const { [key]: _drop, ...rest } = p
        return rest
      }
      const f = entity.fields.find((x) => x.key === key)
      const st = f?.type === "date" ? dateState(analysis, column) : null
      return {
        ...p,
        [key]: { column, confidence: 100, confirmed: true, dateFormat: st?.kind === "ok" ? st.format : undefined },
      }
    })
  }

  const save = async () => {
    setBusy(true)
    setError(null)
    try {
      const r = await storeMapping(orgId, jobId, buildMappingDefinition(entity.key, entity.fields, picks, num))
      setIssues(r.issues)
      setSavedVersion(r.saved ? r.job.mappingVersion : null)
    } catch (e) {
      setError(apiErrorMessage(e, { fallback: t("import.genericError") }))
    } finally {
      setBusy(false)
    }
  }

  if (fields.length === 0) {
    return <p className="text-muted-foreground text-sm">{t("import.mapping.noFields")}</p>
  }

  const issueFor = (key: string) => issues.filter((i) => i.target === key)

  return (
    <div className="space-y-4">
      {error ? (
        <Alert variant="destructive" role="alert">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      ) : null}
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-2">
          <Label htmlFor="map-decimal">{t("import.mapping.decimal")}</Label>
          <NativeSelect
            id="map-decimal"
            value={num.decimalSeparator}
            onChange={(e) => setNum((n) => ({ ...n, decimalSeparator: e.target.value as "." | "," }))}
          >
            <NativeSelectOption value=".">.</NativeSelectOption>
            <NativeSelectOption value=",">,</NativeSelectOption>
          </NativeSelect>
        </div>
        <div className="space-y-2">
          <Label htmlFor="map-thousands">{t("import.mapping.thousands")}</Label>
          <NativeSelect
            id="map-thousands"
            value={num.thousands}
            onChange={(e) => setNum((n) => ({ ...n, thousands: e.target.value as NumberOptions["thousands"] }))}
          >
            <NativeSelectOption value=",">,</NativeSelectOption>
            <NativeSelectOption value=".">.</NativeSelectOption>
            <NativeSelectOption value=" ">{t("import.mapping.thousandsSpace")}</NativeSelectOption>
            <NativeSelectOption value="">{t("import.mapping.thousandsNone")}</NativeSelectOption>
          </NativeSelect>
        </div>
      </div>

      <ul className="space-y-3">
        {fields.map((f) => {
          const pick = picks[f.key]
          const samples = pick ? (analysis.columns.find((c) => c.name.trim() === pick.column.trim())?.samples ?? []) : []
          const date = pick && f.type === "date" ? dateState(analysis, pick.column) : null
          return (
            <li key={f.key} className="space-y-2 rounded border p-3">
              <div className="flex flex-wrap items-center gap-2">
                <Label htmlFor={`map-${f.key}`} className="font-medium">
                  {f.label.en}
                </Label>
                {f.required ? <Badge>{t("import.mapping.required")}</Badge> : null}
                {pick && pick.confidence < 100 ? (
                  <Badge variant="outline">{fill(t("import.mapping.confidence"), { value: pick.confidence })}</Badge>
                ) : null}
              </div>
              <NativeSelect id={`map-${f.key}`} value={pick?.column ?? ""} onChange={(e) => choose(f.key, e.target.value)}>
                <NativeSelectOption value="">{t("import.mapping.skip")}</NativeSelectOption>
                {analysis.headers.map((h, i) => (
                  <NativeSelectOption key={i} value={h.trim()}>
                    {h.trim() || `#${i + 1}`}
                  </NativeSelectOption>
                ))}
              </NativeSelect>
              {samples.length > 0 ? (
                <p className="text-muted-foreground text-xs" dir="auto">
                  {t("import.mapping.samples")}: {samples.join(", ")}
                </p>
              ) : null}
              {pick && pick.confidence < 90 ? (
                <div className="flex items-center gap-2">
                  <Checkbox
                    id={`confirm-${f.key}`}
                    checked={pick.confirmed}
                    onCheckedChange={(v) => setPicks((p) => ({ ...p, [f.key]: { ...pick, confirmed: v === true } }))}
                  />
                  <Label htmlFor={`confirm-${f.key}`}>{t("import.mapping.confirm")}</Label>
                </div>
              ) : null}
              {date && date.kind === "ambiguous" ? (
                <div className="space-y-1">
                  <p className="text-sm">{t("import.mapping.dateAmbiguous")}</p>
                  <NativeSelect
                    aria-label={t("import.mapping.dateFormat")}
                    value={pick?.dateFormat ?? ""}
                    onChange={(e) => setPicks((p) => ({ ...p, [f.key]: { ...pick!, dateFormat: e.target.value || undefined } }))}
                  >
                    <NativeSelectOption value="">{t("import.mapping.chooseFormat")}</NativeSelectOption>
                    {date.formats.map((fmt) => (
                      <NativeSelectOption key={fmt} value={fmt}>
                        {fmt}
                      </NativeSelectOption>
                    ))}
                  </NativeSelect>
                </div>
              ) : null}
              {date && date.kind === "none" ? (
                <NativeSelect
                  aria-label={t("import.mapping.dateFormat")}
                  value={pick?.dateFormat ?? ""}
                  onChange={(e) => setPicks((p) => ({ ...p, [f.key]: { ...pick!, dateFormat: e.target.value || undefined } }))}
                >
                  <NativeSelectOption value="">{t("import.mapping.chooseFormat")}</NativeSelectOption>
                  {DATE_FORMATS.map((fmt) => (
                    <NativeSelectOption key={fmt} value={fmt}>
                      {fmt}
                    </NativeSelectOption>
                  ))}
                </NativeSelect>
              ) : null}
              {issueFor(f.key).map((i) => (
                <p key={i.code} className="text-destructive text-sm" role="alert">
                  {t(`import.mapping.issues.${i.code}` as never)}
                </p>
              ))}
            </li>
          )
        })}
      </ul>
      {savedVersion !== null ? (
        <Alert>
          <AlertDescription>{fill(t("import.mapping.saved"), { version: savedVersion })}</AlertDescription>
        </Alert>
      ) : null}
      <div className="flex gap-2">
        <Button onClick={() => void save()} disabled={busy || blocked.length > 0}>
          {busy ? t("import.mapping.saving") : t("import.mapping.save")}
        </Button>
        {savedVersion !== null && onSaved ? (
          <Button variant="outline" onClick={onSaved}>
            {t("import.continue")}
          </Button>
        ) : null}
      </div>
    </div>
  )
}

export { columnSamples }
