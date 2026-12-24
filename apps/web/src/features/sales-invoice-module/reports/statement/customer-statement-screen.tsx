import { useState } from "react"
import { Printer } from "lucide-react"
import { useTranslation } from "react-i18next"
import { useGetOrganization } from "@/api"
import { parseApiError } from "@workspace/ui/lib/api-error"
import { Button } from "@workspace/ui/components/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@workspace/ui/components/dialog"

import { usePartyList } from "../../../party-module/party-api"
import { formatMinorAmount } from "../../../purchase-order-module/lib/format-money"
import { formatDateOnly } from "@/lib/format-date"
import { useCustomerStatement } from "../../sales-invoice-api"
import { CustomerStatementDocumentView } from "./customer-statement-document-view"
import {
  statementHasActivity,
  statementLineKindKey,
} from "./customer-statement-document"

/**
 * The customer statement screen (#1936). The API has served this report since it was written and no
 * screen rendered it at all, so the screen comes first here and the document second. The screen holds
 * the response, so the document reads it from there and printing costs no second request.
 */
export function CustomerStatementScreen({ orgId }: { orgId: string }) {
  const { t, i18n } = useTranslation("sales-invoice")
  const org = useGetOrganization(orgId)
  const { parties } = usePartyList(orgId, "CUSTOMER", {
    page: 1,
    pageSize: 200,
    scope: "active",
  })
  const [partyId, setPartyId] = useState("")
  const [from, setFrom] = useState("")
  const [to, setTo] = useState("")
  const [printing, setPrinting] = useState(false)
  const { statement, isLoading, error } = useCustomerStatement(
    orgId,
    partyId ? { partyId, from, to } : null
  )
  const money = (value: string) =>
    formatMinorAmount(value, statement?.currency ?? "", i18n.language)

  return (
    <div className="flex flex-col gap-4 p-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <h1 className="text-xl font-semibold text-foreground">
          {t("ui.statement.title")}
        </h1>
        <Button
          variant="outline"
          disabled={!statement}
          onClick={() => setPrinting(true)}
        >
          <Printer className="size-4" />
          {t("ui.statement.action")}
        </Button>
      </div>

      <div className="flex flex-wrap items-end gap-3">
        <label className="flex flex-col gap-1 text-sm">
          <span className="text-xs text-muted-foreground">
            {t("ui.statement.customer")}
          </span>
          <select
            className="h-9 min-w-56 rounded-md border bg-background px-2 text-sm"
            value={partyId}
            onChange={(e) => setPartyId(e.target.value)}
          >
            <option value="">—</option>
            {parties.map((party) => (
              <option key={party.id} value={party.id}>
                {party.displayName}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1 text-sm">
          <span className="text-xs text-muted-foreground">
            {t("ui.statement.from")}
          </span>
          <input
            type="date"
            className="h-9 rounded-md border bg-background px-2 text-sm"
            value={from}
            onChange={(e) => setFrom(e.target.value)}
          />
        </label>
        <label className="flex flex-col gap-1 text-sm">
          <span className="text-xs text-muted-foreground">
            {t("ui.statement.to")}
          </span>
          <input
            type="date"
            className="h-9 rounded-md border bg-background px-2 text-sm"
            value={to}
            onChange={(e) => setTo(e.target.value)}
          />
        </label>
      </div>

      {error ? (
        <p className="text-sm text-destructive">
          {parseApiError(error).message}
        </p>
      ) : null}

      {isLoading ? <p className="text-sm text-muted-foreground">…</p> : null}

      {/* A new screen with no customer chosen has nothing to show; saying so is the difference between
          an empty page and a screen that is waiting for one field. */}
      {!partyId && !isLoading ? (
        <p className="text-sm text-muted-foreground">
          {t("ui.statement.chooseCustomer")}
        </p>
      ) : null}

      {statement ? (
        <div className="flex flex-col gap-3">
          <dl className="grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
            <div className="flex flex-col">
              <dt className="text-xs text-muted-foreground">
                {t("ui.statement.opening")}
              </dt>
              <dd className="tabular-nums">
                {money(statement.openingBalance)}
              </dd>
            </div>
            <div className="flex flex-col">
              <dt className="text-xs text-muted-foreground">
                {t("ui.statement.closing")}
              </dt>
              <dd
                className="font-medium tabular-nums"
                data-testid="statement-closing"
              >
                {money(statement.closingBalance)}
              </dd>
            </div>
            <div className="flex flex-col">
              <dt className="text-xs text-muted-foreground">
                {t("ui.statement.currency")}
              </dt>
              <dd>{statement.currency ?? "—"}</dd>
            </div>
          </dl>

          <div
            className="overflow-x-auto rounded-md border"
            tabIndex={0}
            role="region"
            aria-label={t("ui.statement.title")}
          >
            <table className="w-full text-sm">
              <thead className="bg-muted/50 text-xs text-muted-foreground">
                <tr>
                  {[
                    t("ui.statement.date"),
                    t("ui.statement.number"),
                    t("ui.statement.kindLabel"),
                    t("ui.statement.charge"),
                    t("ui.statement.payment"),
                    t("ui.statement.balance"),
                  ].map((label) => (
                    <th
                      key={label}
                      className="px-3 py-2 text-start font-medium"
                    >
                      {label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {statement.lines.map((line) => (
                  <tr
                    key={`${line.kind}-${line.number}-${line.date}`}
                    className="border-t"
                  >
                    <td className="px-3 py-2 whitespace-nowrap">
                      {formatDateOnly(line.date, i18n.language)}
                    </td>
                    <td className="px-3 py-2">{line.number}</td>
                    <td className="px-3 py-2">
                      {t(statementLineKindKey(line.kind))}
                    </td>
                    <td className="px-3 py-2 whitespace-nowrap tabular-nums">
                      {money(line.charge)}
                    </td>
                    <td className="px-3 py-2 whitespace-nowrap tabular-nums">
                      {money(line.payment)}
                    </td>
                    <td className="px-3 py-2 whitespace-nowrap tabular-nums">
                      {money(line.balance)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {!statementHasActivity(statement) ? (
            <p className="text-sm text-muted-foreground">
              {t("ui.statement.noActivity")}
            </p>
          ) : null}
        </div>
      ) : null}

      <Dialog open={printing} onOpenChange={setPrinting}>
        {/* Print-only overrides: the dialog is a fixed, translated, height-capped box, so a document
            positioned at the page origin would resolve against it and print clipped and offset. */}
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-3xl print:static print:max-h-none print:translate-none print:transform-none print:overflow-visible">
          <DialogHeader>
            <DialogTitle>{t("ui.statement.title")}</DialogTitle>
            <DialogDescription>
              {t("ui.statement.description")}
            </DialogDescription>
          </DialogHeader>
          {statement ? (
            <CustomerStatementDocumentView
              statement={statement}
              organizationName={org.data?.data?.name}
            />
          ) : null}
          <DialogFooter>
            <Button variant="outline" onClick={() => setPrinting(false)}>
              {t("ui.statement.close")}
            </Button>
            <Button onClick={() => window.print()}>
              <Printer className="size-4" />
              {t("ui.statement.action")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
