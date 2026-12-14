import { useState } from "react"
import { useTranslation } from "react-i18next"

import { Badge } from "@workspace/ui/components/badge"
import { Button } from "@workspace/ui/components/button"
import { Checkbox } from "@workspace/ui/components/checkbox"
import { Input } from "@workspace/ui/components/input"
import { Label } from "@workspace/ui/components/label"
import {
  NativeSelect,
  NativeSelectOption,
} from "@workspace/ui/components/native-select"

import type { PlatformBaGetVersion200DataVersion as Version } from "@/api/model"

import type { CatalogModule, CatalogWidget } from "./catalog"
import { selectable } from "./catalog"
import {
  assignableModules,
  isValidKey,
  modulesOf,
  nextOrder,
  sectionsOf,
  widgetsOf,
} from "./composition"

type Mode = Version["modes"][number]

export type ModeActions = {
  saveMode: (mode: Mode) => void
  removeMode: (modeKey: string) => void
  saveSection: (
    modeKey: string,
    sectionKey: string,
    body: { label: { en: string; ar: string }; icon: string; order: number }
  ) => void
  removeSection: (modeKey: string, sectionKey: string) => void
  assignModule: (
    modeKey: string,
    sectionKey: string,
    moduleKey: string,
    order: number
  ) => void
  unassignModule: (
    modeKey: string,
    sectionKey: string,
    moduleKey: string
  ) => void
  assignWidget: (
    modeKey: string,
    widgetKey: string,
    size: string,
    order: number
  ) => void
  unassignWidget: (modeKey: string, widgetKey: string) => void
}

type Props = {
  version: Version
  mode: Mode
  modules: CatalogModule[]
  widgets: CatalogWidget[]
  readOnly: boolean
  busy: boolean
  actions: ModeActions
}

function SectionRow({
  version,
  mode,
  section,
  modules,
  readOnly,
  busy,
  actions,
}: Omit<Props, "widgets"> & { section: Version["sections"][number] }) {
  const { t } = useTranslation("platform-admin")
  const [pick, setPick] = useState("")
  const rows = modulesOf(version.moduleAssignments, mode.key, section.key)
  const options = assignableModules(
    version.moduleKeys,
    version.moduleAssignments,
    mode.key
  )
  const nameOf = (key: string) =>
    modules.find((m) => m.key === key)?.label.en ?? key

  return (
    <div className="space-y-2 rounded-md border p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <div className="text-sm font-medium text-foreground">
            {section.label.en}
          </div>
          <div className="font-mono text-xs text-muted-foreground">
            {section.key}
          </div>
        </div>
        {!readOnly && (
          <Button
            size="sm"
            variant="ghost"
            disabled={busy}
            onClick={() => actions.removeSection(mode.key, section.key)}
          >
            {t("businessApplications.sections.remove")}
          </Button>
        )}
      </div>
      {rows.length === 0 ? (
        readOnly ? (
          <p className="text-xs text-muted-foreground">
            {t("businessApplications.sections.emptyModules")}
          </p>
        ) : (
          <p className="text-xs text-destructive">
            {t("businessApplications.sections.orphan")}
          </p>
        )
      ) : (
        <ul className="space-y-1">
          {rows.map((r) => (
            <li
              key={r.moduleKey}
              className="flex items-center justify-between gap-2 text-sm"
            >
              <span>
                {nameOf(r.moduleKey)}{" "}
                <span className="font-mono text-xs text-muted-foreground">
                  {r.moduleKey}
                </span>
              </span>
              {!readOnly && (
                <Button
                  size="sm"
                  variant="ghost"
                  disabled={busy}
                  onClick={() =>
                    actions.unassignModule(mode.key, section.key, r.moduleKey)
                  }
                >
                  {t("businessApplications.modules.unassign")}
                </Button>
              )}
            </li>
          ))}
        </ul>
      )}
      {!readOnly && (
        <div className="flex flex-wrap items-center gap-2">
          <NativeSelect
            aria-label={t("businessApplications.modules.pick")}
            value={pick}
            onChange={(e) => setPick(e.target.value)}
          >
            <NativeSelectOption value="">
              {t("businessApplications.modules.pick")}
            </NativeSelectOption>
            {options.map((k) => (
              <NativeSelectOption key={k} value={k}>
                {nameOf(k)}
              </NativeSelectOption>
            ))}
          </NativeSelect>
          <Button
            size="sm"
            disabled={pick === "" || busy}
            onClick={() => {
              actions.assignModule(mode.key, section.key, pick, nextOrder(rows))
              setPick("")
            }}
          >
            {t("businessApplications.modules.assign")}
          </Button>
        </div>
      )}
    </div>
  )
}

function AddSection({
  mode,
  version,
  busy,
  actions,
}: Pick<Props, "mode" | "version" | "busy" | "actions">) {
  const { t } = useTranslation("platform-admin")
  const [key, setKey] = useState("")
  const [en, setEn] = useState("")
  const [ar, setAr] = useState("")
  const ready = isValidKey(key) && en.trim() !== "" && ar.trim() !== ""
  return (
    <div className="grid gap-2 sm:grid-cols-[1fr_1fr_1fr_auto]">
      <Input
        aria-label={t("businessApplications.fields.key")}
        placeholder={t("businessApplications.fields.key")}
        className="font-mono"
        value={key}
        onChange={(e) => setKey(e.target.value)}
      />
      <Input
        aria-label={t("businessApplications.fields.labelEn")}
        placeholder={t("businessApplications.fields.labelEn")}
        value={en}
        onChange={(e) => setEn(e.target.value)}
      />
      <Input
        aria-label={t("businessApplications.fields.labelAr")}
        placeholder={t("businessApplications.fields.labelAr")}
        value={ar}
        onChange={(e) => setAr(e.target.value)}
      />
      <Button
        size="sm"
        disabled={!ready || busy}
        onClick={() => {
          actions.saveSection(mode.key, key, {
            label: { en: en.trim(), ar: ar.trim() },
            icon: "folder",
            order: nextOrder(sectionsOf(version.sections, mode.key)),
          })
          setKey("")
          setEn("")
          setAr("")
        }}
      >
        {t("businessApplications.sections.add")}
      </Button>
    </div>
  )
}

function WidgetRows({
  version,
  mode,
  widgets,
  readOnly,
  busy,
  actions,
}: Pick<
  Props,
  "version" | "mode" | "widgets" | "readOnly" | "busy" | "actions"
>) {
  const { t } = useTranslation("platform-admin")
  const [pick, setPick] = useState("")
  const [size, setSize] = useState("")
  const rows = widgetsOf(version.widgetAssignments, mode.key)
  const used = new Set(rows.map((r) => r.widgetKey))
  const options = selectable(widgets).filter((w) => !used.has(w.key))
  const chosen = widgets.find((w) => w.key === pick)
  const nameOf = (key: string) =>
    widgets.find((w) => w.key === key)?.label.en ?? key

  return (
    <div className="space-y-2">
      <h4 className="text-sm font-medium text-foreground">
        {t("businessApplications.widgets.title")}
      </h4>
      {rows.length === 0 && (
        <p className="text-xs text-muted-foreground">
          {t("businessApplications.widgets.empty")}
        </p>
      )}
      <ul className="space-y-1">
        {rows.map((r) => (
          <li
            key={r.widgetKey}
            className="flex items-center justify-between gap-2 text-sm"
          >
            <span>
              {nameOf(r.widgetKey)} <Badge variant="outline">{r.size}</Badge>{" "}
              <span className="font-mono text-xs text-muted-foreground">
                {r.widgetKey}
              </span>
            </span>
            {!readOnly && (
              <Button
                size="sm"
                variant="ghost"
                disabled={busy}
                onClick={() => actions.unassignWidget(mode.key, r.widgetKey)}
              >
                {t("businessApplications.widgets.unassign")}
              </Button>
            )}
          </li>
        ))}
      </ul>
      {!readOnly && (
        <div className="flex flex-wrap items-center gap-2">
          <NativeSelect
            aria-label={t("businessApplications.widgets.pick")}
            value={pick}
            onChange={(e) => {
              setPick(e.target.value)
              setSize(
                widgets.find((w) => w.key === e.target.value)?.sizes[0] ?? ""
              )
            }}
          >
            <NativeSelectOption value="">
              {t("businessApplications.widgets.pick")}
            </NativeSelectOption>
            {options.map((w) => (
              <NativeSelectOption key={w.key} value={w.key}>
                {w.label.en}
              </NativeSelectOption>
            ))}
          </NativeSelect>
          <NativeSelect
            aria-label={t("businessApplications.widgets.size")}
            value={size}
            disabled={!chosen}
            onChange={(e) => setSize(e.target.value)}
          >
            {(chosen?.sizes ?? []).map((s) => (
              <NativeSelectOption key={s} value={s}>
                {s}
              </NativeSelectOption>
            ))}
          </NativeSelect>
          <Button
            size="sm"
            disabled={!chosen || size === "" || busy}
            onClick={() => {
              actions.assignWidget(mode.key, pick, size, nextOrder(rows))
              setPick("")
              setSize("")
            }}
          >
            {t("businessApplications.widgets.assign")}
          </Button>
        </div>
      )}
    </div>
  )
}

/** One mode: its details, sections with module assignments, and widgets. */
export function ModeCard(props: Props) {
  const { t } = useTranslation("platform-admin")
  const { version, mode, readOnly, busy, actions } = props
  const [en, setEn] = useState(mode.label.en)
  const [ar, setAr] = useState(mode.label.ar)
  const [isDefault, setIsDefault] = useState(mode.isDefault ?? false)
  const dirty =
    en !== mode.label.en ||
    ar !== mode.label.ar ||
    isDefault !== (mode.isDefault ?? false)
  const sections = sectionsOf(version.sections, mode.key)

  return (
    <article
      className="space-y-4 rounded-lg border p-4"
      aria-label={mode.label.en}
      data-testid={`ba-mode-${mode.key}`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <h3 className="text-base font-semibold text-foreground">
            {mode.label.en}
          </h3>
          <span className="font-mono text-xs text-muted-foreground">
            {mode.key}
          </span>
          {mode.isDefault && (
            <Badge>{t("businessApplications.modes.fallback")}</Badge>
          )}
          <Badge variant="outline">{mode.layout}</Badge>
        </div>
        {!readOnly && (
          <Button
            size="sm"
            variant="ghost"
            disabled={busy}
            onClick={() => actions.removeMode(mode.key)}
          >
            {t("businessApplications.modes.remove")}
          </Button>
        )}
      </div>
      {!readOnly && (
        <div className="grid items-end gap-2 sm:grid-cols-[1fr_1fr_auto_auto]">
          <div className="space-y-1">
            <Label htmlFor={`ba-mode-en-${mode.key}`}>
              {t("businessApplications.fields.labelEn")}
            </Label>
            <Input
              id={`ba-mode-en-${mode.key}`}
              value={en}
              onChange={(e) => setEn(e.target.value)}
            />
          </div>
          <div className="space-y-1">
            <Label htmlFor={`ba-mode-ar-${mode.key}`}>
              {t("businessApplications.fields.labelAr")}
            </Label>
            <Input
              id={`ba-mode-ar-${mode.key}`}
              value={ar}
              onChange={(e) => setAr(e.target.value)}
            />
          </div>
          <div className="flex items-center gap-2 pb-2">
            <Checkbox
              id={`ba-mode-default-${mode.key}`}
              checked={isDefault}
              onCheckedChange={(v) => setIsDefault(v === true)}
            />
            <Label htmlFor={`ba-mode-default-${mode.key}`}>
              {t("businessApplications.modes.isFallback")}
            </Label>
          </div>
          <Button
            size="sm"
            disabled={!dirty || en.trim() === "" || ar.trim() === "" || busy}
            onClick={() =>
              actions.saveMode({
                ...mode,
                label: { en: en.trim(), ar: ar.trim() },
                isDefault,
              })
            }
          >
            {t("businessApplications.modes.save")}
          </Button>
        </div>
      )}
      <div className="space-y-2">
        <h4 className="text-sm font-medium text-foreground">
          {t("businessApplications.sections.title")}
        </h4>
        {sections.length === 0 && (
          <p className="text-xs text-muted-foreground">
            {t("businessApplications.sections.empty")}
          </p>
        )}
        {sections.map((s) => (
          <SectionRow key={s.key} {...props} section={s} />
        ))}
        {!readOnly && (
          <AddSection
            mode={mode}
            version={version}
            busy={busy}
            actions={actions}
          />
        )}
      </div>
      <WidgetRows {...props} />
    </article>
  )
}
