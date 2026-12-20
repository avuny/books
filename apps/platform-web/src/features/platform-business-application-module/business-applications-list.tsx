import { useState } from "react"
import { Link } from "@tanstack/react-router"
import { useQueryClient } from "@tanstack/react-query"
import { useTranslation } from "react-i18next"
import { parseApiError } from "@workspace/ui/lib/api-error"

import { Alert, AlertDescription } from "@workspace/ui/components/alert"
import { Badge } from "@workspace/ui/components/badge"
import { Button, buttonVariants } from "@workspace/ui/components/button"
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

import {
  getPlatformBaListQueryKey,
  usePlatformBaCreate,
  usePlatformBaList,
} from "@/api"

import { useAppTypes } from "../platform-app-type-module"
import { useCurrentAdmin } from "../platform-auth-module"

import { isValidKey } from "./composition"

const EMPTY = {
  key: "",
  en: "",
  ar: "",
  descEn: "",
  descAr: "",
  icon: "layout-grid",
}

function CreateForm({ onDone }: { onDone: () => void }) {
  const { t } = useTranslation("platform-admin")
  const queryClient = useQueryClient()
  const create = usePlatformBaCreate()
  const [f, setF] = useState(EMPTY)
  const [error, setError] = useState<string | null>(null)
  const set = (k: keyof typeof EMPTY) => (e: { target: { value: string } }) =>
    setF((s) => ({ ...s, [k]: e.target.value }))
  const ready =
    isValidKey(f.key) &&
    [f.en, f.ar, f.descEn, f.descAr].every((v) => v.trim() !== "") &&
    isValidKey(f.icon)

  const onSubmit = async () => {
    setError(null)
    try {
      await create.mutateAsync({
        data: {
          key: f.key,
          label: { en: f.en.trim(), ar: f.ar.trim() },
          description: { en: f.descEn.trim(), ar: f.descAr.trim() },
          icon: f.icon,
        },
      })
      await queryClient.invalidateQueries({
        queryKey: getPlatformBaListQueryKey(),
      })
      setF(EMPTY)
      onDone()
    } catch (e) {
      setError(parseApiError(e).message || t("auth.signIn.genericError"))
    }
  }

  const field = (k: keyof typeof EMPTY, label: string, mono = false) => (
    <div className="space-y-1">
      <Label htmlFor={`ba-create-${k}`}>{label}</Label>
      <Input
        id={`ba-create-${k}`}
        className={mono ? "font-mono" : undefined}
        value={f[k]}
        onChange={set(k)}
      />
    </div>
  )

  return (
    <div className="space-y-3 rounded-md border p-4">
      <h2 className="text-base font-semibold text-foreground">
        {t("businessApplications.create.title")}
      </h2>
      <div className="grid gap-3 md:grid-cols-2">
        {field("key", t("businessApplications.fields.key"), true)}
        {field("icon", t("businessApplications.fields.icon"), true)}
        {field("en", t("businessApplications.fields.labelEn"))}
        {field("ar", t("businessApplications.fields.labelAr"))}
        {field("descEn", t("businessApplications.fields.descriptionEn"))}
        {field("descAr", t("businessApplications.fields.descriptionAr"))}
      </div>
      <p className="text-xs text-muted-foreground">
        {t("businessApplications.fields.keyHint")}
      </p>
      {error && (
        <Alert variant="destructive">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}
      <div className="flex gap-2">
        <Button disabled={!ready || create.isPending} onClick={onSubmit}>
          {t("businessApplications.create.submit")}
        </Button>
        <Button variant="ghost" onClick={onDone}>
          {t("businessApplications.cancel")}
        </Button>
      </div>
    </div>
  )
}

export function BusinessApplicationsList() {
  const { t } = useTranslation("platform-admin")
  const { hasPermission } = useCurrentAdmin()
  const canCreate = hasPermission("create:platform-business-application")
  const query = usePlatformBaList()
  const { appTypes } = useAppTypes()
  const [creating, setCreating] = useState(false)
  const apps = query.data?.data.applications ?? []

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
          {t("businessApplications.title")}
        </h1>
        {canCreate && !creating && (
          <Button onClick={() => setCreating(true)}>
            {t("businessApplications.create.open")}
          </Button>
        )}
      </div>
      {creating && <CreateForm onDone={() => setCreating(false)} />}
      {apps.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          {t("businessApplications.empty")}
        </p>
      ) : (
        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t("businessApplications.columns.key")}</TableHead>
                <TableHead>{t("businessApplications.columns.name")}</TableHead>
                <TableHead>{t("appTypes.application.title")}</TableHead>
                <TableHead>
                  {t("businessApplications.columns.status")}
                </TableHead>
                <TableHead />
              </TableRow>
            </TableHeader>
            <TableBody>
              {apps.map((app) => (
                <TableRow key={app.id}>
                  <TableCell className="font-mono text-xs">{app.key}</TableCell>
                  <TableCell>{app.label.en}</TableCell>
                  <TableCell>
                    {appTypes.find(
                      (a) =>
                        a.id ===
                        (app as { appTypeId?: string | null }).appTypeId
                    )?.name.en ?? t("appTypes.application.notClassifiedOption")}
                  </TableCell>
                  <TableCell>
                    <Badge
                      variant={
                        app.status === "active" ? "secondary" : "outline"
                      }
                    >
                      {t(`businessApplications.status.${app.status}`)}
                    </Badge>
                  </TableCell>
                  <TableCell className="text-right">
                    <Link
                      to="/business-applications/$applicationId"
                      params={{ applicationId: app.id }}
                      className={buttonVariants({
                        variant: "ghost",
                        size: "sm",
                      })}
                    >
                      {t("businessApplications.openLabel")}
                    </Link>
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
