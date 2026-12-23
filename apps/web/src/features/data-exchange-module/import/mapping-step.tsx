import { useEffect, useState } from "react"
import { useTranslation } from "react-i18next"

import { Alert, AlertDescription } from "@workspace/ui/components/alert"
import { Badge } from "@workspace/ui/components/badge"
import { Button } from "@workspace/ui/components/button"
import { Checkbox } from "@workspace/ui/components/checkbox"
import { Input } from "@workspace/ui/components/input"
import { Label } from "@workspace/ui/components/label"
import {
  NativeSelect,
  NativeSelectOption,
} from "@workspace/ui/components/native-select"
import { apiErrorMessage, fill } from "@workspace/ui/lib/api-error"
import {
  DATE_FORMATS,
  type DataExchangeEntityDto,
  type ImportAnalysis,
  type MappingTemplateDto,
} from "@avuny/contracts"

import {
  fetchMappingSuggestion,
  findTemplatesForHeaders,
  saveMappingTemplate,
  storeMapping,
} from "./import-api"
import {
  blockers,
  buildMappingDefinition,
  columnSamples,
  defaultTemplateName,
  dateState,
  mappableFields,
  moneyUnitFromDefinition,
  picksFromDefinition,
  picksFromSuggestion,
  type MoneyUnit,
  type NumberOptions,
  type Picks,
} from "./mapping-model"
import { localizedLabel } from "../entity-label"

type Props = {
  orgId: string
  jobId: string
  entity: DataExchangeEntityDto
  analysis: ImportAnalysis
  onSaved?: () => void
}

export function MappingStep({
  orgId,
  jobId,
  entity,
  analysis,
  onSaved,
}: Props) {
  const { t, i18n } = useTranslation("data-exchange")
  const lang = i18n.resolvedLanguage ?? i18n.language
  const fields = mappableFields(entity.fields)
  const [picks, setPicks] = useState<Picks>({})
  const [num, setNum] = useState<NumberOptions>({
    decimalSeparator: ".",
    thousands: ",",
  })
  // null: a saved mapping with money columns and no unit. The person chooses, nothing is guessed.
  const [moneyUnit, setMoneyUnit] = useState<MoneyUnit | null>("major")
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [issues, setIssues] = useState<{ code: string; target?: string }[]>([])
  const [savedVersion, setSavedVersion] = useState<number | null>(null)
  const [matches, setMatches] = useState<MappingTemplateDto[]>([])
  const [notice, setNotice] = useState<string | null>(null)
  const [tplName, setTplName] = useState("")
  const [tplVisibility, setTplVisibility] = useState<"PRIVATE" | "ORG">(
    "PRIVATE"
  )

  useEffect(() => {
    let live = true
    findTemplatesForHeaders(
      orgId,
      entity.key,
      analysis.headers.map((h) => h.trim())
    )
      .then((items) => live && setMatches(items))
      .catch(() => live && setMatches([]))
    return () => {
      live = false
    }
  }, [orgId, entity.key, analysis.headers])

  useEffect(() => {
    let live = true
    fetchMappingSuggestion(orgId, jobId)
      .then(
        (s) => live && setPicks(picksFromSuggestion(s, analysis, entity.fields))
      )
      .catch(
        (e) =>
          live &&
          setError(apiErrorMessage(e, { fallback: t("import.genericError") }))
      )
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
        [key]: {
          column,
          confidence: 100,
          confirmed: true,
          dateFormat: st?.kind === "ok" ? st.format : undefined,
        },
      }
    })
  }

  const applyTemplate = (tpl: MappingTemplateDto) => {
    const r = picksFromDefinition(tpl.definition, analysis, entity.fields)
    setPicks(r.picks)
    setNum(r.num)
    setMoneyUnit(moneyUnitFromDefinition(tpl.definition, entity.fields))
    setSavedVersion(null)
    setNotice(fill(t("import.mapping.templates.applied"), { name: tpl.name }))
  }

  const saveTemplate = async () => {
    setBusy(true)
    setError(null)
    try {
      const saved = await saveMappingTemplate(orgId, {
        entity: entity.key,
        name: tplName.trim() || defaultTemplateName(entity.label.en),
        visibility: tplVisibility,
        definition: buildMappingDefinition(
          entity.key,
          entity.fields,
          picks,
          num,
          moneyUnit ?? "major"
        ),
        headers: analysis.headers.map((h) => h.trim()),
      })
      setMatches((m) => [saved, ...m])
      setTplName("")
      setNotice(t("import.mapping.templates.saved"))
    } catch (e) {
      setError(apiErrorMessage(e, { fallback: t("import.genericError") }))
    } finally {
      setBusy(false)
    }
  }

  const save = async () => {
    setBusy(true)
    setError(null)
    try {
      const r = await storeMapping(
        orgId,
        jobId,
        buildMappingDefinition(
          entity.key,
          entity.fields,
          picks,
          num,
          moneyUnit ?? "major"
        )
      )
      setIssues(r.issues)
      setSavedVersion(r.saved ? r.job.mappingVersion : null)
    } catch (e) {
      setError(apiErrorMessage(e, { fallback: t("import.genericError") }))
    } finally {
      setBusy(false)
    }
  }

  if (fields.length === 0) {
    return (
      <p className="text-sm text-muted-foreground">
        {t("import.mapping.noFields")}
      </p>
    )
  }

  const issueFor = (key: string) => issues.filter((i) => i.target === key)

  return (
    <div className="space-y-4">
      {error ? (
        <Alert variant="destructive" role="alert">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      ) : null}
      {matches.length > 0 ? (
        <div className="space-y-2 rounded border p-3">
          <p className="text-sm font-medium">
            {t("import.mapping.templates.matches")}
          </p>
          <ul className="space-y-1">
            {matches.map((m) => (
              <li
                key={m.id}
                className="flex items-center justify-between gap-2 text-sm"
              >
                <span dir="auto">{m.name}</span>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => applyTemplate(m)}
                >
                  {t("import.mapping.templates.apply")}
                </Button>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
      {notice ? (
        <Alert>
          <AlertDescription>{notice}</AlertDescription>
        </Alert>
      ) : null}
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-2">
          <Label htmlFor="map-decimal">{t("import.mapping.decimal")}</Label>
          <NativeSelect
            id="map-decimal"
            value={num.decimalSeparator}
            onChange={(e) =>
              setNum((n) => ({
                ...n,
                decimalSeparator: e.target.value as "." | ",",
              }))
            }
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
            onChange={(e) =>
              setNum((n) => ({
                ...n,
                thousands: e.target.value as NumberOptions["thousands"],
              }))
            }
          >
            <NativeSelectOption value=",">,</NativeSelectOption>
            <NativeSelectOption value=".">.</NativeSelectOption>
            <NativeSelectOption value=" ">
              {t("import.mapping.thousandsSpace")}
            </NativeSelectOption>
            <NativeSelectOption value="">
              {t("import.mapping.thousandsNone")}
            </NativeSelectOption>
          </NativeSelect>
        </div>
      </div>

      <ul className="space-y-3">
        {fields.map((f) => {
          const pick = picks[f.key]
          const samples = pick
            ? (analysis.columns.find(
                (c) => c.name.trim() === pick.column.trim()
              )?.samples ?? [])
            : []
          const date =
            pick && f.type === "date" ? dateState(analysis, pick.column) : null
          return (
            <li key={f.key} className="space-y-2 rounded border p-3">
              <div className="flex flex-wrap items-center gap-2">
                <Label htmlFor={`map-${f.key}`} className="font-medium">
                  {localizedLabel(f.label, lang)}
                </Label>
                {f.required ? (
                  <Badge>{t("import.mapping.required")}</Badge>
                ) : null}
                {pick && pick.confidence < 100 ? (
                  <Badge variant="outline">
                    {fill(t("import.mapping.confidence"), {
                      value: pick.confidence,
                    })}
                  </Badge>
                ) : null}
              </div>
              <NativeSelect
                id={`map-${f.key}`}
                value={pick?.column ?? ""}
                onChange={(e) => choose(f.key, e.target.value)}
              >
                <NativeSelectOption value="">
                  {t("import.mapping.skip")}
                </NativeSelectOption>
                {analysis.headers.map((h, i) => (
                  <NativeSelectOption key={i} value={h.trim()}>
                    {h.trim() || `#${i + 1}`}
                  </NativeSelectOption>
                ))}
              </NativeSelect>
              {samples.length > 0 ? (
                <p className="text-xs text-muted-foreground" dir="auto">
                  {t("import.mapping.samples")}: {samples.join(", ")}
                </p>
              ) : null}
              {pick && pick.confidence < 90 ? (
                <div className="flex items-center gap-2">
                  <Checkbox
                    id={`confirm-${f.key}`}
                    checked={pick.confirmed}
                    onCheckedChange={(v) =>
                      setPicks((p) => ({
                        ...p,
                        [f.key]: { ...pick, confirmed: v === true },
                      }))
                    }
                  />
                  <Label htmlFor={`confirm-${f.key}`}>
                    {t("import.mapping.confirm")}
                  </Label>
                </div>
              ) : null}
              {date && date.kind === "ambiguous" ? (
                <div className="space-y-1">
                  <p className="text-sm">{t("import.mapping.dateAmbiguous")}</p>
                  <NativeSelect
                    aria-label={t("import.mapping.dateFormat")}
                    value={pick?.dateFormat ?? ""}
                    onChange={(e) =>
                      setPicks((p) => ({
                        ...p,
                        [f.key]: {
                          ...pick!,
                          dateFormat: e.target.value || undefined,
                        },
                      }))
                    }
                  >
                    <NativeSelectOption value="">
                      {t("import.mapping.chooseFormat")}
                    </NativeSelectOption>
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
                  onChange={(e) =>
                    setPicks((p) => ({
                      ...p,
                      [f.key]: {
                        ...pick!,
                        dateFormat: e.target.value || undefined,
                      },
                    }))
                  }
                >
                  <NativeSelectOption value="">
                    {t("import.mapping.chooseFormat")}
                  </NativeSelectOption>
                  {DATE_FORMATS.map((fmt) => (
                    <NativeSelectOption key={fmt} value={fmt}>
                      {fmt}
                    </NativeSelectOption>
                  ))}
                </NativeSelect>
              ) : null}
              {issueFor(f.key).map((i) => (
                <p
                  key={i.code}
                  className="text-sm text-destructive"
                  role="alert"
                >
                  {t(`import.mapping.issues.${i.code}` as never)}
                </p>
              ))}
            </li>
          )
        })}
      </ul>
      {savedVersion !== null ? (
        <Alert>
          <AlertDescription>
            {fill(t("import.mapping.saved"), { version: savedVersion })}
          </AlertDescription>
        </Alert>
      ) : null}
      {entity.fields.some((f) => f.money) ? (
        <div className="space-y-1">
          <Label htmlFor="money-unit">
            {t("import.mapping.moneyUnit.label")}
          </Label>
          <NativeSelect
            id="money-unit"
            value={moneyUnit ?? ""}
            onChange={(e) => {
              setSavedVersion(null)
              setMoneyUnit(
                e.target.value === "major" || e.target.value === "minor"
                  ? e.target.value
                  : null
              )
            }}
          >
            <NativeSelectOption value="">
              {t("import.mapping.moneyUnit.choose")}
            </NativeSelectOption>
            <NativeSelectOption value="major">
              {t("import.mapping.moneyUnit.major")}
            </NativeSelectOption>
            <NativeSelectOption value="minor">
              {t("import.mapping.moneyUnit.minor")}
            </NativeSelectOption>
          </NativeSelect>
          {moneyUnit === null ? (
            <Alert>
              <AlertDescription>
                {t("import.mapping.moneyUnit.legacyNotice")}
              </AlertDescription>
            </Alert>
          ) : null}
        </div>
      ) : null}
      <div className="space-y-2 rounded border p-3">
        <p className="text-sm font-medium">
          {t("import.mapping.templates.saveTitle")}
        </p>
        <div className="grid gap-2 sm:grid-cols-2">
          <div className="space-y-1">
            <Label htmlFor="tpl-name">
              {t("import.mapping.templates.name")}
            </Label>
            <Input
              id="tpl-name"
              value={tplName}
              maxLength={120}
              placeholder={t("import.mapping.templates.namePlaceholder")}
              onChange={(e) => setTplName(e.target.value)}
            />
          </div>
          <div className="space-y-1">
            <Label htmlFor="tpl-visibility">
              {t("import.mapping.templates.visibility")}
            </Label>
            <NativeSelect
              id="tpl-visibility"
              value={tplVisibility}
              onChange={(e) =>
                setTplVisibility(e.target.value as "PRIVATE" | "ORG")
              }
            >
              <NativeSelectOption value="PRIVATE">
                {t("import.mapping.templates.private")}
              </NativeSelectOption>
              <NativeSelectOption value="ORG">
                {t("import.mapping.templates.org")}
              </NativeSelectOption>
            </NativeSelect>
          </div>
        </div>
        <Button
          variant="outline"
          onClick={() => void saveTemplate()}
          disabled={
            busy ||
            blocked.length > 0 ||
            moneyUnit === null ||
            Object.keys(picks).length === 0
          }
        >
          {t("import.mapping.templates.save")}
        </Button>
      </div>
      <div className="flex gap-2">
        <Button
          onClick={() => void save()}
          disabled={busy || blocked.length > 0 || moneyUnit === null}
        >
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
