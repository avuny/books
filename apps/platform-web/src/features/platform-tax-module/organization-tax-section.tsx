import { useState } from "react"
import { useTranslation } from "react-i18next"
import { parseApiError } from "@workspace/ui/lib/api-error"

import { Alert, AlertDescription } from "@workspace/ui/components/alert"
import { Badge } from "@workspace/ui/components/badge"
import { Button } from "@workspace/ui/components/button"
import { Spinner } from "@workspace/ui/components/spinner"

import { usePlatformListTaxCodes, usePlatformListTaxRates } from "@/api"
import { useCurrentAdmin } from "../platform-auth-module"

const TAX_READ_PERMISSION = "read:platform-tax"

/**
 * The organisation's tax codes and their rate history, read only (#1266, slice S1).
 *
 * A rate carries no status of its own: the sign-off lives on the code, so the badge here is the
 * code's DRAFT or ACTIVE state and a rate row is never labelled signed or unsigned. There is no
 * edit, add or sign control anywhere in this section - those would be a write slice, and whether
 * the back office may write a tenant's tax rows at all is still Khaled's call.
 *
 * A failure here is stated inside the section and never takes the organisation record down with it.
 */
export function OrganizationTaxSection({ orgId }: { orgId: string }) {
  const { t } = useTranslation("platform-admin")
  const { hasPermission } = useCurrentAdmin()
  const [openCodeId, setOpenCodeId] = useState<string | null>(null)
  const [onlyUnsigned, setOnlyUnsigned] = useState(false)
  const codesQuery = usePlatformListTaxCodes(orgId)

  if (!hasPermission(TAX_READ_PERMISSION)) return null

  const title = t("organizations.tax.title")

  if (codesQuery.isPending) {
    return (
      <section className="space-y-3">
        <h2 className="text-sm font-medium">{title}</h2>
        <div className="flex items-center gap-2 text-sm text-muted-foreground">
          <Spinner className="size-4" />
          {t("shell.loading")}
        </div>
      </section>
    )
  }

  if (codesQuery.isError) {
    return (
      <section className="space-y-3">
        <h2 className="text-sm font-medium">{title}</h2>
        <Alert variant="destructive">
          <AlertDescription>
            {parseApiError(codesQuery.error)?.message ??
              t("organizations.tax.loadFailed")}
          </AlertDescription>
        </Alert>
      </section>
    )
  }

  const allCodes = codesQuery.data?.data.items ?? []
  // "Unsigned" is the CODE's state, not a rate's: a rate row carries no status at all, so a code
  // still in DRAFT without a signer is what the original ask called an unsigned draft.
  const unsigned = allCodes.filter(
    (code) => code.status === "DRAFT" && !code.signedOffAt
  )
  const codes = onlyUnsigned ? unsigned : allCodes
  const missingFor = (code: (typeof allCodes)[number]): string[] => {
    const missing: string[] = []
    if (!code.sourceRef) missing.push(t("organizations.tax.missingSource"))
    if (!code.signedOffAt) missing.push(t("organizations.tax.missingSigner"))
    if (code.rateCount === 0) missing.push(t("organizations.tax.missingRate"))
    return missing
  }

  return (
    <section className="space-y-3">
      <h2 className="text-sm font-medium">{title}</h2>
      <p className="text-sm text-muted-foreground">
        {t("organizations.tax.note")}
      </p>
      {allCodes.length > 0 ? (
        <Button
          variant={onlyUnsigned ? "secondary" : "ghost"}
          size="sm"
          aria-pressed={onlyUnsigned}
          onClick={() => setOnlyUnsigned(!onlyUnsigned)}
        >
          {t("organizations.tax.onlyUnsigned", { count: unsigned.length })}
        </Button>
      ) : null}
      {codes.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          {onlyUnsigned
            ? t("organizations.tax.noneUnsigned")
            : t("organizations.tax.empty")}
        </p>
      ) : (
        <ul className="divide-y divide-border rounded-lg border border-border">
          {codes.map((code) => {
            const open = openCodeId === code.id
            return (
              <li key={code.id} className="space-y-2 px-3 py-2">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-sm font-medium">{code.code}</span>
                  <Badge
                    variant={code.status === "ACTIVE" ? "secondary" : "outline"}
                  >
                    {t(`organizations.tax.status.${code.status}`, {
                      defaultValue: code.status,
                    })}
                  </Badge>
                  <span className="text-sm text-muted-foreground">
                    {code.nameEn}
                    {code.nameAr ? ` · ${code.nameAr}` : ""}
                  </span>
                  <span className="ml-auto text-xs text-muted-foreground">
                    {t("organizations.tax.rateCount", { count: code.rateCount })}
                  </span>
                </div>
                <dl className="grid grid-cols-1 gap-x-4 gap-y-1 text-xs text-muted-foreground sm:grid-cols-2">
                  <div>
                    <dt className="inline">{t("organizations.tax.sourceRef")}: </dt>
                    <dd className="inline">
                      {code.sourceRef ?? t("organizations.tax.noSource")}
                    </dd>
                  </div>
                  <div>
                    <dt className="inline">{t("organizations.tax.signOff")}: </dt>
                    <dd className="inline">
                      {code.signedOffAt
                        ? new Intl.DateTimeFormat(undefined, {
                            dateStyle: "medium",
                          }).format(new Date(code.signedOffAt))
                        : t("organizations.tax.notSigned")}
                    </dd>
                  </div>
                </dl>
                {missingFor(code).length > 0 ? (
                  <p className="text-xs text-muted-foreground">
                    {t("organizations.tax.missing", {
                      items: missingFor(code).join(", "),
                    })}
                  </p>
                ) : null}
                {code.rateCount > 0 ? (
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => setOpenCodeId(open ? null : code.id)}
                    aria-expanded={open}
                  >
                    {open
                      ? t("organizations.tax.hideRates")
                      : t("organizations.tax.showRates")}
                  </Button>
                ) : (
                  <p className="text-xs text-muted-foreground">
                    {t("organizations.tax.noRates")}
                  </p>
                )}
                {open ? <TaxRateHistory orgId={orgId} codeId={code.id} /> : null}
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}

/** One code's rate rows, oldest first, with an open-ended row shown as open rather than blank. */
function TaxRateHistory({ orgId, codeId }: { orgId: string; codeId: string }) {
  const { t } = useTranslation("platform-admin")
  const ratesQuery = usePlatformListTaxRates(orgId, codeId)

  if (ratesQuery.isPending) {
    return (
      <div className="flex items-center gap-2 text-xs text-muted-foreground">
        <Spinner className="size-3" />
        {t("shell.loading")}
      </div>
    )
  }
  if (ratesQuery.isError) {
    return (
      <Alert variant="destructive">
        <AlertDescription>
          {parseApiError(ratesQuery.error)?.message ??
            t("organizations.tax.loadFailed")}
        </AlertDescription>
      </Alert>
    )
  }

  const rates = ratesQuery.data?.data.items ?? []
  return (
    <table className="w-full text-xs">
      <thead className="text-muted-foreground">
        <tr>
          <th className="text-start font-medium">
            {t("organizations.tax.rate")}
          </th>
          <th className="text-start font-medium">
            {t("organizations.tax.from")}
          </th>
          <th className="text-start font-medium">{t("organizations.tax.to")}</th>
          <th className="text-start font-medium">
            {t("organizations.tax.rateNote")}
          </th>
        </tr>
      </thead>
      <tbody>
        {rates.map((rate) => (
          <tr key={rate.id}>
            <td className="tabular-nums">{(rate.rateBps / 100).toFixed(2)}%</td>
            <td className="tabular-nums">{rate.effectiveFrom}</td>
            <td className="tabular-nums">
              {rate.effectiveTo ?? t("organizations.tax.openEnded")}
            </td>
            <td>{rate.note ?? t("organizations.tax.noNote")}</td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}
