import { useTranslation } from "react-i18next"
import type { CustomerStatementResponse } from "@avuny/contracts"

import { formatMinorAmount } from "../../../purchase-order-module/lib/format-money"
import { formatDateOnly } from "@/lib/format-date"
import {
  CUSTOMER_STATEMENT_DOCUMENT_ID,
  CUSTOMER_STATEMENT_DOCUMENT_PRINT_CSS,
  statementDocumentLines,
  statementHasActivity,
  statementLineKindKey,
} from "./customer-statement-document"

/**
 * The printable customer statement (#1936). Everything comes from the response the screen already
 * holds: the server's line order, the running balance on each line, and the opening and closing
 * balances. Nothing is recomputed here. It follows the page direction, so Arabic prints right to left.
 */
export function CustomerStatementDocumentView({
  statement,
  organizationName,
}: {
  statement: CustomerStatementResponse
  organizationName?: string | null
}) {
  const { t, i18n } = useTranslation("sales-invoice")
  const money = (value: string) =>
    formatMinorAmount(value, statement.currency ?? "", i18n.language)
  const generatedAt = new Intl.DateTimeFormat(i18n.language, {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date())
  const lines = statementDocumentLines(statement)

  return (
    <>
      <style>{CUSTOMER_STATEMENT_DOCUMENT_PRINT_CSS}</style>
      <div
        id={CUSTOMER_STATEMENT_DOCUMENT_ID}
        className="mx-auto w-full max-w-full min-w-0 space-y-4 bg-white p-4 text-sm text-black"
      >
        <header className="flex flex-col gap-2 border-b border-black pb-3 sm:flex-row sm:flex-wrap sm:items-start sm:justify-between">
          <div className="space-y-0.5">
            {organizationName ? (
              <div className="text-base font-bold">{organizationName}</div>
            ) : null}
            <div className="text-xs text-black/70">
              {t("ui.statement.seller")}
            </div>
          </div>
          <div className="space-y-0.5 text-start sm:text-end">
            <div className="text-base font-bold">
              {t("ui.statement.documentTitle")}
            </div>
            {statement.partyName ? (
              <div className="text-xs">{statement.partyName}</div>
            ) : null}
            <div className="text-xs">
              {statement.from || statement.to
                ? t("ui.statement.range", {
                    from: statement.from
                      ? formatDateOnly(statement.from, i18n.language)
                      : "—",
                    to: statement.to
                      ? formatDateOnly(statement.to, i18n.language)
                      : "—",
                  })
                : t("ui.statement.allDates")}
            </div>
          </div>
        </header>

        <dl className="grid grid-cols-2 gap-x-4 gap-y-1 text-xs sm:grid-cols-4">
          <div className="flex flex-col">
            <dt className="text-[11px] text-black/60">
              {t("ui.statement.customer")}
            </dt>
            <dd>{statement.partyName ?? "—"}</dd>
          </div>
          <div className="flex flex-col">
            <dt className="text-[11px] text-black/60">
              {t("ui.statement.currency")}
            </dt>
            <dd>{statement.currency ?? "—"}</dd>
          </div>
          <div className="flex flex-col">
            <dt className="text-[11px] text-black/60">
              {t("ui.statement.opening")}
            </dt>
            <dd className="tabular-nums">{money(statement.openingBalance)}</dd>
          </div>
          <div className="flex flex-col">
            <dt className="text-[11px] text-black/60">
              {t("ui.statement.closing")}
            </dt>
            <dd className="font-semibold tabular-nums">
              {money(statement.closingBalance)}
            </dd>
          </div>
        </dl>

        <table className="w-full text-xs">
          <thead className="border-b border-black/40">
            <tr>
              <th className="w-px py-1 pe-2 text-start font-semibold whitespace-nowrap">
                {t("ui.statement.date")}
              </th>
              <th className="py-1 pe-2 text-start font-semibold">
                {t("ui.statement.number")}
              </th>
              <th className="w-px py-1 pe-2 text-start font-semibold whitespace-nowrap">
                {t("ui.statement.kindLabel")}
              </th>
              <th className="w-px py-1 pe-2 text-start font-semibold whitespace-nowrap">
                {t("ui.statement.charge")}
              </th>
              <th className="w-px py-1 pe-2 text-start font-semibold whitespace-nowrap">
                {t("ui.statement.payment")}
              </th>
              <th className="w-px py-1 text-end font-semibold whitespace-nowrap">
                {t("ui.statement.balance")}
              </th>
            </tr>
          </thead>
          <tbody>
            {lines.map((line) => (
              <tr
                key={`${line.kind}-${line.number}-${line.date}`}
                className="border-b border-black/10"
              >
                <td className="py-1 pe-2 align-top whitespace-nowrap tabular-nums">
                  {formatDateOnly(line.date, i18n.language)}
                </td>
                <td className="py-1 pe-2 align-top [overflow-wrap:anywhere]">
                  {line.number}
                  {line.reference ? (
                    <span className="block text-black/60">
                      {line.reference}
                    </span>
                  ) : null}
                </td>
                <td className="py-1 pe-2 align-top whitespace-nowrap">
                  {t(statementLineKindKey(line.kind))}
                </td>
                <td className="py-1 pe-2 align-top whitespace-nowrap tabular-nums">
                  {money(line.charge)}
                </td>
                <td className="py-1 pe-2 align-top whitespace-nowrap tabular-nums">
                  {money(line.payment)}
                </td>
                <td className="py-1 text-end align-top whitespace-nowrap tabular-nums">
                  {money(line.balance)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>

        {!statementHasActivity(statement) ? (
          <p className="text-xs text-black/70">
            {t("ui.statement.noActivity")}
          </p>
        ) : null}

        <footer className="border-t border-black/20 pt-2 text-[11px] text-black/70">
          {t("ui.statement.generatedAt", { date: generatedAt })}
        </footer>
      </div>
    </>
  )
}
