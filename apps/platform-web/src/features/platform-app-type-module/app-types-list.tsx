import { useState } from "react"
import { useTranslation } from "react-i18next"
import { parseApiError } from "@workspace/ui/lib/api-error"

import { Alert, AlertDescription } from "@workspace/ui/components/alert"
import { Badge } from "@workspace/ui/components/badge"
import { Button } from "@workspace/ui/components/button"
import { Input } from "@workspace/ui/components/input"
import { Label } from "@workspace/ui/components/label"
import { Spinner } from "@workspace/ui/components/spinner"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@workspace/ui/components/table"

import { APP_TYPE_KEY_PATTERN } from "@avuny/contracts/platform-admin"

import { useCurrentAdmin } from "../platform-auth-module"

import {
  isEmptyAppType,
  useAppTypes,
  useCreateAppType,
  useUpdateAppType,
  type AppType,
} from "./app-type-api"

// Composition only: strings + API behavior wired into the list and forms.
// An app type is the category (ERP, GYM, Dental); a business application sits
// inside a type. The type grants nothing - the plan grants modules (#1772).

function CreateForm({ onDone }: { onDone: () => void }) {
  const { t } = useTranslation("platform-admin")
  const create = useCreateAppType()
  const [key, setKey] = useState("")
  const [en, setEn] = useState("")
  const [ar, setAr] = useState("")
  const [error, setError] = useState<string | null>(null)
  const ready =
    APP_TYPE_KEY_PATTERN.test(key) && en.trim() !== "" && ar.trim() !== ""

  const onSubmit = async () => {
    setError(null)
    try {
      await create.mutateAsync({
        key,
        name: { en: en.trim(), ar: ar.trim() },
      })
      onDone()
    } catch (e) {
      setError(parseApiError(e).message || t("auth.signIn.genericError"))
    }
  }

  return (
    <div className="space-y-3 rounded-md border p-4">
      <h2 className="text-base font-semibold text-foreground">
        {t("appTypes.create.title")}
      </h2>
      <div className="grid gap-3 md:grid-cols-3">
        <div className="space-y-1">
          <Label htmlFor="app-type-create-key">
            {t("appTypes.fields.key")}
          </Label>
          <Input
            id="app-type-create-key"
            className="font-mono"
            value={key}
            onChange={(e) => setKey(e.target.value)}
          />
        </div>
        <div className="space-y-1">
          <Label htmlFor="app-type-create-en">
            {t("appTypes.fields.nameEn")}
          </Label>
          <Input
            id="app-type-create-en"
            value={en}
            onChange={(e) => setEn(e.target.value)}
          />
        </div>
        <div className="space-y-1">
          <Label htmlFor="app-type-create-ar">
            {t("appTypes.fields.nameAr")}
          </Label>
          <Input
            id="app-type-create-ar"
            value={ar}
            onChange={(e) => setAr(e.target.value)}
          />
        </div>
      </div>
      <p className="text-xs text-muted-foreground">
        {t("appTypes.fields.keyHint")}
      </p>
      {error && (
        <Alert variant="destructive">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}
      <div className="flex gap-2">
        <Button disabled={!ready} loading={create.isPending} onClick={onSubmit}>
          {t("appTypes.create.submit")}
        </Button>
        <Button variant="ghost" onClick={onDone}>
          {t("appTypes.cancel")}
        </Button>
      </div>
    </div>
  )
}

function EditForm({
  appType,
  onDone,
}: {
  appType: AppType
  onDone: () => void
}) {
  const { t } = useTranslation("platform-admin")
  const update = useUpdateAppType()
  const [en, setEn] = useState(appType.name.en)
  const [ar, setAr] = useState(appType.name.ar)
  const [isActive, setIsActive] = useState(appType.isActive)
  const [error, setError] = useState<string | null>(null)
  const ready = en.trim() !== "" && ar.trim() !== ""

  const onSubmit = async () => {
    setError(null)
    try {
      await update.mutateAsync({
        appTypeId: appType.id,
        data: { name: { en: en.trim(), ar: ar.trim() }, isActive },
      })
      onDone()
    } catch (e) {
      setError(parseApiError(e).message || t("auth.signIn.genericError"))
    }
  }

  return (
    <div className="space-y-3 rounded-md border p-4">
      <h2 className="text-base font-semibold text-foreground">
        {t("appTypes.edit.title", { key: appType.key })}
      </h2>
      <div className="grid gap-3 md:grid-cols-2">
        <div className="space-y-1">
          <Label htmlFor="app-type-edit-en">
            {t("appTypes.fields.nameEn")}
          </Label>
          <Input
            id="app-type-edit-en"
            value={en}
            onChange={(e) => setEn(e.target.value)}
          />
        </div>
        <div className="space-y-1">
          <Label htmlFor="app-type-edit-ar">
            {t("appTypes.fields.nameAr")}
          </Label>
          <Input
            id="app-type-edit-ar"
            value={ar}
            onChange={(e) => setAr(e.target.value)}
          />
        </div>
      </div>
      <label className="flex items-center gap-2 text-sm text-foreground">
        <input
          type="checkbox"
          checked={isActive}
          onChange={(e) => setIsActive(e.target.checked)}
        />
        {t("appTypes.fields.isActive")}
      </label>
      <p className="text-xs text-muted-foreground">
        {t("appTypes.fields.isActiveHint")}
      </p>
      {error && (
        <Alert variant="destructive">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}
      <div className="flex gap-2">
        <Button disabled={!ready} loading={update.isPending} onClick={onSubmit}>
          {t("appTypes.edit.submit")}
        </Button>
        <Button variant="ghost" onClick={onDone}>
          {t("appTypes.cancel")}
        </Button>
      </div>
    </div>
  )
}

export function AppTypesList() {
  const { t } = useTranslation("platform-admin")
  const { hasPermission } = useCurrentAdmin()
  const canCreate = hasPermission("create:platform-app-type")
  const canUpdate = hasPermission("update:platform-app-type")
  const query = useAppTypes()
  const [creating, setCreating] = useState(false)
  const [editingId, setEditingId] = useState<string | null>(null)
  const appTypes = query.appTypes
  const editing = appTypes.find((a) => a.id === editingId) ?? null

  if (query.isPending) {
    return (
      <div className="flex items-center gap-2 text-sm text-muted-foreground">
        <Spinner className="size-4" />
        {t("shell.loading")}
      </div>
    )
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-lg font-semibold text-foreground">
          {t("appTypes.title")}
        </h1>
        {canCreate && !creating && (
          <Button onClick={() => setCreating(true)}>
            {t("appTypes.create.open")}
          </Button>
        )}
      </div>
      <p className="text-sm text-muted-foreground">{t("appTypes.hint")}</p>
      {creating && <CreateForm onDone={() => setCreating(false)} />}
      {editing && (
        <EditForm
          key={editing.id}
          appType={editing}
          onDone={() => setEditingId(null)}
        />
      )}
      {query.isError ? (
        <Alert variant="destructive">
          <AlertDescription>
            {parseApiError(query.error).message ||
              t("auth.signIn.genericError")}
          </AlertDescription>
        </Alert>
      ) : appTypes.length === 0 ? (
        <p className="text-sm text-muted-foreground">{t("appTypes.empty")}</p>
      ) : (
        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t("appTypes.columns.key")}</TableHead>
                <TableHead>{t("appTypes.columns.name")}</TableHead>
                <TableHead>{t("appTypes.columns.applications")}</TableHead>
                <TableHead>{t("appTypes.columns.status")}</TableHead>
                <TableHead />
              </TableRow>
            </TableHeader>
            <TableBody>
              {appTypes.map((appType) => (
                <TableRow key={appType.id}>
                  <TableCell className="font-mono text-xs">
                    {appType.key}
                  </TableCell>
                  <TableCell>
                    {appType.name.en}
                    <span className="text-muted-foreground">
                      {" · "}
                      {appType.name.ar}
                    </span>
                  </TableCell>
                  <TableCell>
                    {isEmptyAppType(appType)
                      ? t("appTypes.noApplications")
                      : t("appTypes.applicationCount", {
                          count: appType.applicationCount,
                        })}
                  </TableCell>
                  <TableCell>
                    <Badge variant={appType.isActive ? "secondary" : "outline"}>
                      {t(
                        appType.isActive
                          ? "appTypes.status.active"
                          : "appTypes.status.inactive"
                      )}
                    </Badge>
                  </TableCell>
                  <TableCell className="text-end">
                    {canUpdate && (
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => setEditingId(appType.id)}
                      >
                        {t("appTypes.edit.open")}
                      </Button>
                    )}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}
    </div>
  )
}
