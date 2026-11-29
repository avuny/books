import { Link } from "@tanstack/react-router"
import { useTranslation } from "react-i18next"
import { ArrowLeft } from "lucide-react"

import { buttonVariants } from "@workspace/ui/components/button"
import { Spinner } from "@workspace/ui/components/spinner"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@workspace/ui/components/table"

import { usePlatformPricingPreview } from "@/api"

// Prices are stored in minor units; two decimals is the common case (EGP, USD).
const money = (currency: string, amountMinor: number) =>
  new Intl.NumberFormat("en", { style: "currency", currency }).format(
    amountMinor / 100
  )

/** The public pricing table as customers would see it (A2-05). Read only. */
export function PricingPreview() {
  const { t } = useTranslation("platform-admin")
  const query = usePlatformPricingPreview()
  const data = query.data?.data

  if (query.isPending || !data) {
    return (
      <div className="flex items-center gap-2 text-sm text-muted-foreground">
        <Spinner className="size-4" />
        {t("shell.loading")}
      </div>
    )
  }

  const cell = (
    row: (typeof data.rows)[number],
    entries: { key: string; value: boolean | string | number }[]
  ) => {
    const value = entries.find((e) => e.key === row.key)?.value
    if (value === undefined)
      return row.group === "limit"
        ? t("plans.pricing.notSet")
        : t("plans.pricing.notIncluded")
    if (typeof value === "boolean")
      return value
        ? t("plans.pricing.included")
        : t("plans.pricing.notIncluded")
    if (value === -1) return t("plans.pricing.unlimited")
    return row.unit && row.group === "limit"
      ? `${value} ${row.unit}`
      : String(value)
  }

  return (
    <div className="space-y-4">
      <Link
        to="/plans"
        className={buttonVariants({ variant: "ghost", size: "sm" })}
      >
        <ArrowLeft className="size-4" />
        {t("plans.backLabel")}
      </Link>
      <div>
        <h1 className="text-lg font-semibold text-foreground">
          {t("plans.pricing.title")}
        </h1>
        <p className="text-sm text-muted-foreground">
          {t("plans.pricing.description")}
        </p>
      </div>
      {data.plans.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          {t("plans.pricing.empty")}
        </p>
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>{t("plans.pricing.feature")}</TableHead>
              {data.plans.map((p) => (
                <TableHead key={p.id}>
                  {p.name}
                  <span className="ml-1 text-xs text-muted-foreground">
                    {t("plans.pricing.version", { version: p.version })}
                  </span>
                </TableHead>
              ))}
            </TableRow>
          </TableHeader>
          <TableBody>
            <TableRow>
              <TableCell className="font-medium">
                {t("plans.pricing.price")}
              </TableCell>
              {data.plans.map((p) => (
                <TableCell key={p.id}>
                  {p.prices.length === 0
                    ? t("plans.pricing.noPrice")
                    : p.prices.map((price) => (
                        <div key={`${price.currency}-${price.interval}`}>
                          {t("plans.pricing.perInterval", {
                            amount: money(price.currency, price.amountMinor),
                            interval: price.interval,
                          })}
                        </div>
                      ))}
                  {p.trialDays > 0 && (
                    <div className="text-xs text-muted-foreground">
                      {t("plans.pricing.trialDays", { count: p.trialDays })}
                    </div>
                  )}
                </TableCell>
              ))}
            </TableRow>
            {data.rows.map((row) => (
              <TableRow key={row.key}>
                <TableCell>{row.label}</TableCell>
                {data.plans.map((p) => (
                  <TableCell key={p.id} className="text-muted-foreground">
                    {cell(row, p.entries as never)}
                  </TableCell>
                ))}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
    </div>
  )
}
