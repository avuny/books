import { useState } from "react"
import { useTranslation } from "react-i18next"

import { Alert, AlertDescription } from "@workspace/ui/components/alert"
import { PackageIcon } from "lucide-react"

import { Button } from "@workspace/ui/components/button"
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@workspace/ui/components/card"
import { Label } from "@workspace/ui/components/label"
import {
  NativeSelect,
  NativeSelectOption,
} from "@workspace/ui/components/native-select"
import { apiErrorMessage, fill, unwrap } from "@workspace/ui/lib/api-error"
import {
  PACKAGE_SCOPE_KEYS,
  type ExportPackageResponse,
} from "@avuny/contracts"

import { AXIOS_INSTANCE } from "@/mutator/axios-instance"
import { saveFile } from "./save-file"

type Scope = (typeof PACKAGE_SCOPE_KEYS)[number]

/** Builds a migration package of the caller's own data and downloads the ZIP. Lists what was left out. */
export function PackageExport({ orgId }: { orgId: string }) {
  const { t } = useTranslation("data-exchange")
  const [scope, setScope] = useState<Scope>("MASTER_DATA")
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [result, setResult] = useState<ExportPackageResponse | null>(null)

  const run = async () => {
    setBusy(true)
    setError(null)
    setResult(null)
    try {
      const res = await AXIOS_INSTANCE.post(
        `/api/dataExchange/organizations/${orgId}/data-exchange/packages/export`,
        { scope }
      )
      const data = unwrap<ExportPackageResponse>(res.data)
      saveFile(data.fileName, data.contentType, data.content, data.encoding)
      setResult(data)
    } catch (e) {
      setError(apiErrorMessage(e, { fallback: t("export.package.failed") }))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Card className="mt-6 max-w-2xl" data-testid="package-export">
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <PackageIcon
            className="size-4 text-muted-foreground"
            aria-hidden="true"
          />
          {t("export.package.title")}
        </CardTitle>
        <CardDescription>{t("export.package.intro")}</CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        <div className="space-y-1.5">
          <Label htmlFor="package-scope">{t("export.package.scope")}</Label>
          <NativeSelect
            id="package-scope"
            value={scope}
            onChange={(e) => setScope(e.target.value as Scope)}
          >
            {PACKAGE_SCOPE_KEYS.map((k) => (
              <NativeSelectOption key={k} value={k}>
                {t(`export.package.scopes.${k}` as never)}
              </NativeSelectOption>
            ))}
          </NativeSelect>
        </div>
        {error ? (
          <Alert variant="destructive">
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        ) : null}
        {result ? (
          <div className="space-y-1 text-sm">
            <p>
              {fill(t("export.package.done"), {
                count: result.entities.length,
              })}
            </p>
            <ul className="list-disc ps-5">
              {result.entities.map((e) => (
                <li key={e.entity}>
                  {e.entity}: {fill(t("export.rows"), { count: e.rowCount })}
                </li>
              ))}
            </ul>
            {result.skipped.length > 0 ? (
              <>
                <p className="font-medium">{t("export.package.skipped")}</p>
                <ul className="list-disc ps-5">
                  {result.skipped.map((s) => (
                    <li key={s.entity}>
                      {s.entity}:{" "}
                      {t(`export.package.reasons.${s.reason}` as never)}
                    </li>
                  ))}
                </ul>
              </>
            ) : null}
          </div>
        ) : null}
      </CardContent>
      <CardFooter className="justify-end border-t bg-muted/50">
        <Button size="lg" loading={busy} onClick={() => void run()}>
          {busy ? null : <PackageIcon aria-hidden="true" />}
          {busy ? t("export.running") : t("export.package.run")}
        </Button>
      </CardFooter>
    </Card>
  )
}
