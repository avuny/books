import { useState } from "react"
import { useTranslation } from "react-i18next"
import { ArrowLeft } from "lucide-react"

import { Alert, AlertDescription } from "@workspace/ui/components/alert"
import { Badge } from "@workspace/ui/components/badge"
import { Button } from "@workspace/ui/components/button"
import { Input } from "@workspace/ui/components/input"
import { Label } from "@workspace/ui/components/label"
import { Spinner } from "@workspace/ui/components/spinner"
import { Textarea } from "@workspace/ui/components/textarea"
import {
  NativeSelect,
  NativeSelectOption,
} from "@workspace/ui/components/native-select"

import {
  usePlatformBaAssignDraftModule,
  usePlatformBaAssignDraftWidget,
  usePlatformBaCatalog,
  usePlatformBaGet,
  usePlatformBaGetVersion,
  usePlatformBaPublishVersion,
  usePlatformBaRemoveDraftMode,
  usePlatformBaRemoveDraftSection,
  usePlatformBaRetireVersion,
  usePlatformBaRevertVersion,
  usePlatformBaSetDraftModules,
  usePlatformBaUnassignDraftModule,
  usePlatformBaUnassignDraftWidget,
  usePlatformBaUpsertDraftMode,
  usePlatformBaUpsertDraftSection,
  usePlatformBaValidateVersion,
} from "@/api"

import { ApplicationAppTypeSelect } from "../platform-app-type-module"
import { useCurrentAdmin } from "../platform-auth-module"

import { toCatalogModules, toCatalogWidgets } from "./catalog"
import { activeModes, isValidKey, nextOrder } from "./composition"
import { revertState } from "./revert"
import { ModeCard, type ModeActions } from "./mode-card"
import { ModuleAllowList } from "./module-allow-list"
import { PublishPanel } from "./publish-panel"
import { useDraftActions } from "./use-draft-actions"

const DATE_FORMAT = new Intl.DateTimeFormat("en", { dateStyle: "medium" })

type Problem = { path: string; problem: string }

function AddMode({
  nextOrderValue,
  busy,
  layouts,
  onAdd,
}: {
  nextOrderValue: number
  busy: boolean
  layouts: string[]
  onAdd: (
    key: string,
    en: string,
    ar: string,
    layout: string,
    order: number
  ) => void
}) {
  const { t } = useTranslation("platform-admin")
  const [key, setKey] = useState("")
  const [en, setEn] = useState("")
  const [ar, setAr] = useState("")
  const [layout, setLayout] = useState(layouts[0] ?? "standard")
  const ready = isValidKey(key) && en.trim() !== "" && ar.trim() !== ""
  return (
    <div className="space-y-2 rounded-lg border border-dashed p-4">
      <h3 className="text-sm font-medium text-foreground">
        {t("businessApplications.modes.addTitle")}
      </h3>
      <div className="grid gap-2 md:grid-cols-[1fr_1fr_1fr_auto_auto]">
        <div className="space-y-1">
          <Label htmlFor="ba-add-mode-key">
            {t("businessApplications.fields.key")}
          </Label>
          <Input
            id="ba-add-mode-key"
            className="font-mono"
            value={key}
            onChange={(e) => setKey(e.target.value)}
          />
        </div>
        <div className="space-y-1">
          <Label htmlFor="ba-add-mode-en">
            {t("businessApplications.fields.labelEn")}
          </Label>
          <Input
            id="ba-add-mode-en"
            value={en}
            onChange={(e) => setEn(e.target.value)}
          />
        </div>
        <div className="space-y-1">
          <Label htmlFor="ba-add-mode-ar">
            {t("businessApplications.fields.labelAr")}
          </Label>
          <Input
            id="ba-add-mode-ar"
            value={ar}
            onChange={(e) => setAr(e.target.value)}
          />
        </div>
        <div className="space-y-1">
          <Label htmlFor="ba-add-mode-layout">
            {t("businessApplications.modes.layout")}
          </Label>
          <NativeSelect
            id="ba-add-mode-layout"
            value={layout}
            onChange={(e) => setLayout(e.target.value)}
          >
            {layouts.map((l) => (
              <NativeSelectOption key={l} value={l}>
                {l}
              </NativeSelectOption>
            ))}
          </NativeSelect>
        </div>
        <div className="flex items-end">
          <Button
            disabled={!ready || busy}
            onClick={() => {
              onAdd(key, en.trim(), ar.trim(), layout, nextOrderValue)
              setKey("")
              setEn("")
              setAr("")
            }}
          >
            {t("businessApplications.modes.add")}
          </Button>
        </div>
      </div>
      <p className="text-xs text-muted-foreground">
        {t("businessApplications.fields.keyHint")}
      </p>
    </div>
  )
}

type Props = { applicationId: string; onBack: () => void }

// Composition only: strings and API calls wired into the editors.
export function BusinessApplicationEditor({ applicationId, onBack }: Props) {
  const { t } = useTranslation("platform-admin")
  const { hasPermission } = useCurrentAdmin()
  const canEdit = hasPermission("update:platform-business-application")
  const canPublish = hasPermission("publish:platform-business-application")
  const canRetire = hasPermission("retire:platform-business-application")
  const canRevert = hasPermission("publish:platform-business-application")

  const appQuery = usePlatformBaGet(applicationId)
  const catalogQuery = usePlatformBaCatalog()
  const app = appQuery.data?.data
  const versions = app?.versions ?? []
  const draft = versions.find((v) => v.status === "draft")
  const latestPublished = [...versions]
    .filter((v) => v.status === "published")
    .sort((a, b) => (b.versionNumber ?? 0) - (a.versionNumber ?? 0))[0]
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const nextVersionNumber =
    Math.max(0, ...versions.map((v) => v.versionNumber ?? 0)) + 1
  const shown =
    versions.find((v) => v.id === selectedId) ??
    draft ??
    latestPublished ??
    versions[0]
  const versionQuery = usePlatformBaGetVersion(applicationId, shown?.id ?? "", {
    query: { enabled: !!shown },
  })
  const version = versionQuery.data?.data.version

  const { run, error, busy } = useDraftActions(applicationId, shown?.id ?? null)
  const [problems, setProblems] = useState<Problem[] | null>(null)

  const setModules = usePlatformBaSetDraftModules()
  const upsertMode = usePlatformBaUpsertDraftMode()
  const removeMode = usePlatformBaRemoveDraftMode()
  const upsertSection = usePlatformBaUpsertDraftSection()
  const removeSection = usePlatformBaRemoveDraftSection()
  const assignModule = usePlatformBaAssignDraftModule()
  const unassignModule = usePlatformBaUnassignDraftModule()
  const assignWidget = usePlatformBaAssignDraftWidget()
  const unassignWidget = usePlatformBaUnassignDraftWidget()
  const validate = usePlatformBaValidateVersion()
  const publish = usePlatformBaPublishVersion()
  const retireVersion = usePlatformBaRetireVersion()
  const revertVersion = usePlatformBaRevertVersion()
  const [revertReason, setRevertReason] = useState("")

  if (appQuery.isPending || !app) {
    return (
      <div className="flex items-center gap-2 text-sm text-muted-foreground">
        <Spinner className="size-4" />
        {t("shell.loading")}
      </div>
    )
  }

  const catalog = catalogQuery.data?.data
  const modules = toCatalogModules(catalog?.modules ?? [])
  const widgets = toCatalogWidgets(catalog?.widgets ?? [])
  const isDraft = shown?.status === "draft"
  const editable = canEdit && isDraft && app.application.status !== "retired"
  const readOnly = !editable

  const actions: ModeActions = {
    saveMode: (m) =>
      run(() =>
        upsertMode.mutateAsync({
          applicationId,
          modeKey: m.key,
          data: {
            label: m.label,
            icon: m.icon,
            order: m.order,
            layout: m.layout,
            isDefault: m.isDefault ?? false,
          },
        })
      ),
    removeMode: (modeKey) =>
      run(() => removeMode.mutateAsync({ applicationId, modeKey })),
    saveSection: (modeKey, sectionKey, data) =>
      run(() =>
        upsertSection.mutateAsync({ applicationId, modeKey, sectionKey, data })
      ),
    removeSection: (modeKey, sectionKey) =>
      run(() =>
        removeSection.mutateAsync({ applicationId, modeKey, sectionKey })
      ),
    assignModule: (modeKey, sectionKey, moduleKey, order) =>
      run(() =>
        assignModule.mutateAsync({
          applicationId,
          modeKey,
          sectionKey,
          moduleKey,
          data: { order },
        })
      ),
    unassignModule: (modeKey, sectionKey, moduleKey) =>
      run(() =>
        unassignModule.mutateAsync({
          applicationId,
          modeKey,
          sectionKey,
          moduleKey,
        })
      ),
    assignWidget: (modeKey, widgetKey, size, order) =>
      run(() =>
        assignWidget.mutateAsync({
          applicationId,
          modeKey,
          widgetKey,
          data: { order, size },
        })
      ),
    unassignWidget: (modeKey, widgetKey) =>
      run(() =>
        unassignWidget.mutateAsync({ applicationId, modeKey, widgetKey })
      ),
  }

  const onValidate = async () => {
    if (!shown) return
    const ok = await run(async () => {
      const res = await validate.mutateAsync({
        applicationId,
        versionId: shown.id,
      })
      setProblems(res.data.problems)
    })
    if (!ok) setProblems(null)
  }

  const onPublish = async (reason: string) => {
    if (!shown) return
    const ok = await run(() =>
      publish.mutateAsync({
        applicationId,
        versionId: shown.id,
        data: { reason },
      })
    )
    if (ok) {
      setProblems(null)
      setSelectedId(null)
    }
  }

  const modes = version ? activeModes(version.modes) : []

  return (
    <div className="space-y-6">
      <div className="space-y-2">
        <Button variant="ghost" size="sm" onClick={onBack}>
          <ArrowLeft className="size-4" />
          {t("businessApplications.backLabel")}
        </Button>
        <div className="flex flex-wrap items-center gap-2">
          <h1 className="text-lg font-semibold text-foreground">
            {app.application.label.en}
          </h1>
          <span className="font-mono text-xs text-muted-foreground">
            {app.application.key}
          </span>
          <Badge variant="secondary">
            {t(`businessApplications.status.${app.application.status}`)}
          </Badge>
        </div>
        <p className="text-sm text-muted-foreground">
          {app.application.description.en}
        </p>
      </div>

      <ApplicationAppTypeSelect
        applicationId={applicationId}
        label={app.application.label}
        description={app.application.description}
        icon={app.application.icon}
        // appTypeId is on the summary DTO since slice 2b-1; until the client
        // is regenerated it is read defensively and defaults to unclassified.
        appTypeId={
          (app.application as { appTypeId?: string | null }).appTypeId ?? null
        }
        canEdit={canEdit}
        onChanged={() => void appQuery.refetch()}
      />

      {error && (
        <Alert variant="destructive">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}

      <section className="space-y-2" aria-labelledby="ba-versions-title">
        <h2
          id="ba-versions-title"
          className="text-base font-semibold text-foreground"
        >
          {t("businessApplications.versions.title")}
        </h2>
        <ul className="flex flex-wrap gap-2">
          {versions.map((v) => (
            <li key={v.id}>
              <Button
                size="sm"
                variant={v.id === shown?.id ? "default" : "outline"}
                onClick={() => {
                  setSelectedId(v.id)
                  setProblems(null)
                }}
              >
                {v.status === "draft"
                  ? t("businessApplications.versions.draftNext", {
                      number: nextVersionNumber,
                    })
                  : `v${v.versionNumber}`}
                {v.status === "retired" &&
                  ` (${t("businessApplications.status.retired")})`}
              </Button>
            </li>
          ))}
        </ul>
        {shown && shown.status !== "draft" && (
          <p className="text-xs text-muted-foreground">
            {t("businessApplications.versions.immutable")}
            {shown.publishedAt &&
              ` ${DATE_FORMAT.format(new Date(shown.publishedAt))}.`}
            {shown.publishReason && ` ${shown.publishReason}`}
          </p>
        )}
        {canRetire && shown?.status === "published" && (
          <Button
            size="sm"
            variant="outline"
            disabled={busy}
            onClick={() =>
              run(() =>
                retireVersion.mutateAsync({
                  applicationId,
                  versionId: shown.id,
                })
              )
            }
          >
            {t("businessApplications.versions.retire")}
          </Button>
        )}
        {shown?.status === "published" &&
          (() => {
            const revert = revertState(shown, {
              draftOpen: !!draft,
              canRevert,
            })
            return (
              <div className="space-y-2">
                {revert.allowed && (
                  <Label htmlFor="ba-revert-reason">
                    {t("businessApplications.versions.revertReason")}
                  </Label>
                )}
                {revert.allowed && (
                  <Textarea
                    id="ba-revert-reason"
                    rows={2}
                    value={revertReason}
                    onChange={(e) => setRevertReason(e.target.value)}
                  />
                )}
                <Button
                  size="sm"
                  variant="outline"
                  disabled={
                    busy || !revert.allowed || revertReason.trim() === ""
                  }
                  onClick={async () => {
                    const ok = await run(() =>
                      revertVersion.mutateAsync({
                        applicationId,
                        versionId: shown.id,
                        data: { reason: revertReason },
                      })
                    )
                    if (ok) {
                      setRevertReason("")
                      setSelectedId(null)
                    }
                  }}
                >
                  {t("businessApplications.versions.revert", {
                    number: shown.versionNumber,
                  })}
                </Button>
                {!revert.allowed && (
                  <p className="text-xs text-muted-foreground">
                    {t(revert.reasonKey)}
                  </p>
                )}
                {revert.allowed && revertReason.trim() === "" && (
                  <p className="text-xs text-muted-foreground">
                    {t("businessApplications.versions.revertNeedsReason")}
                  </p>
                )}
              </div>
            )
          })()}
        {canEdit &&
          !draft &&
          app.application.status !== "retired" &&
          version && (
            <Button
              size="sm"
              disabled={busy}
              onClick={async () => {
                const ok = await run(() =>
                  setModules.mutateAsync({
                    applicationId,
                    data: { moduleKeys: version.moduleKeys },
                  })
                )
                if (ok) setSelectedId(null)
              }}
            >
              {t("businessApplications.versions.startDraft")}
            </Button>
          )}
      </section>

      {version?.lastValidationReport &&
        version.lastValidationReport.length > 0 &&
        isDraft && (
          <Alert variant="destructive">
            <AlertDescription>
              {t("businessApplications.publish.lastFailed")}
              <ul className="mt-1 list-disc ps-4">
                {version.lastValidationReport.map((p) => (
                  <li key={`${p.path}:${p.problem}`}>
                    <span className="font-mono text-xs">{p.path}</span>{" "}
                    {p.problem}
                  </li>
                ))}
              </ul>
            </AlertDescription>
          </Alert>
        )}

      {versionQuery.isPending && shown ? (
        <Spinner className="size-4" />
      ) : version ? (
        <>
          <ModuleAllowList
            key={`${version.id}:${version.moduleKeys.join(",")}`}
            catalog={modules}
            saved={version.moduleKeys}
            readOnly={readOnly}
            busy={busy}
            onSave={(keys) =>
              run(() =>
                setModules.mutateAsync({
                  applicationId,
                  data: { moduleKeys: keys },
                })
              )
            }
          />
          <section className="space-y-3" aria-labelledby="ba-modes-title">
            <h2
              id="ba-modes-title"
              className="text-base font-semibold text-foreground"
            >
              {t("businessApplications.modes.title")}
            </h2>
            {modes.length === 0 && (
              <p className="text-sm text-muted-foreground">
                {t("businessApplications.modes.empty")}
              </p>
            )}
            {modes.map((m) => (
              <ModeCard
                key={`${version.id}:${m.key}:${m.label.en}:${m.label.ar}:${m.isDefault}`}
                version={version}
                mode={m}
                modules={modules}
                widgets={widgets}
                readOnly={readOnly}
                busy={busy}
                actions={actions}
              />
            ))}
            {!readOnly && (
              <AddMode
                nextOrderValue={nextOrder(modes)}
                busy={busy}
                layouts={["standard", "pos"]}
                onAdd={(key, en, ar, layout, order) =>
                  run(() =>
                    upsertMode.mutateAsync({
                      applicationId,
                      modeKey: key,
                      data: {
                        label: { en, ar },
                        icon: "layout-grid",
                        order,
                        layout: layout as "standard" | "pos",
                        isDefault: modes.length === 0,
                      },
                    })
                  )
                }
              />
            )}
          </section>
          {editable && (
            <PublishPanel
              problems={problems}
              canPublish={canPublish}
              busy={busy}
              onValidate={onValidate}
              onPublish={onPublish}
            />
          )}
        </>
      ) : null}
    </div>
  )
}
