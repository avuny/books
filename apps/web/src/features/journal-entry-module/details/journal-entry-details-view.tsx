import { ArrowLeft } from "lucide-react"
import { Button } from "@workspace/ui/components/button"
import { Skeleton } from "@workspace/ui/components/skeleton"

import { JournalEntryStatusBadge } from "../components"
import {
  formatJournalDate,
  formatJournalTimestamp,
  formatMinorAmount,
} from "../lib"
import type { JournalEntryDto } from "../types"

export type JournalEntryDetailsViewCopy = {
  backLabel: string
  readOnlyNote: string
  statusLabel: string
  dateLabel: string
  descriptionLabel: string
  totalLabel: string
  sourceLabel: string
  sourceRefLabel: string
  postedAtLabel: string
  createdAtLabel: string
  updatedAtLabel: string
  reversalOfLabel: string
  reversedByLabel: string
  linesTitle: string
  accountLabel: string
  debitLabel: string
  creditLabel: string
  lineDescriptionLabel: string
  noneLabel: string
  locale: string
}

export interface JournalEntryDetailsViewProps {
  entry: JournalEntryDto | null
  isLoading: boolean
  /** Already localized. Shown instead of the entry when loading failed. */
  errorMessage?: string | null
  copy: JournalEntryDetailsViewCopy
  /** Entry number of the entry this one reverses, when resolved. */
  reversalOfNumber?: string | null
  /** Entry number of the entry that reversed this one, when resolved. */
  reversedByNumber?: string | null
  onBack?: () => void
  onViewEntry?: (entryId: string) => void
}

// UI only. No i18n, API, auth or navigation knowledge. Read-only: no edit,
// post, reverse or delete control exists on this view (#1151).
export function JournalEntryDetailsView({
  entry,
  isLoading,
  errorMessage,
  copy,
  reversalOfNumber,
  reversedByNumber,
  onBack,
  onViewEntry,
}: JournalEntryDetailsViewProps) {
  return (
    <div className="flex flex-col gap-6">
      {onBack ? (
        <div>
          <Button type="button" variant="ghost" size="sm" onClick={onBack}>
            <ArrowLeft className="size-4 rtl:rotate-180" aria-hidden />
            {copy.backLabel}
          </Button>
        </div>
      ) : null}

      {isLoading ? (
        <div className="grid gap-4" aria-busy>
          <Skeleton className="h-7 w-1/3" />
          <Skeleton className="h-40 w-full" />
        </div>
      ) : !entry ? (
        <p role="alert" className="text-sm text-destructive">
          {errorMessage}
        </p>
      ) : (
        <>
          <div className="min-w-0 space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-xl font-semibold text-foreground">
                {entry.entryNumber}
              </h1>
              <JournalEntryStatusBadge
                status={entry.status}
                label={copy.statusLabel}
              />
            </div>
            {entry.description ? (
              <p className="text-sm text-muted-foreground">
                {entry.description}
              </p>
            ) : null}
            <p className="text-sm text-muted-foreground">{copy.readOnlyNote}</p>
          </div>

          <dl className="grid grid-cols-1 gap-4 text-sm sm:grid-cols-2 lg:grid-cols-3">
            <div>
              <dt className="text-xs text-muted-foreground">
                {copy.dateLabel}
              </dt>
              <dd className="text-foreground tabular-nums">
                {formatJournalDate(entry.date, copy.locale)}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-muted-foreground">
                {copy.totalLabel}
              </dt>
              <dd className="text-foreground tabular-nums">
                {formatMinorAmount(
                  entry.totalDebit,
                  entry.currency,
                  copy.locale
                )}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-muted-foreground">
                {copy.postedAtLabel}
              </dt>
              <dd className="text-foreground tabular-nums">
                {formatJournalTimestamp(entry.postedAt, copy.locale)}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-muted-foreground">
                {copy.sourceLabel}
              </dt>
              <dd className="text-foreground">
                {entry.sourceType ?? copy.noneLabel}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-muted-foreground">
                {copy.sourceRefLabel}
              </dt>
              <dd className="text-foreground">
                {entry.sourceRef ?? copy.noneLabel}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-muted-foreground">
                {copy.createdAtLabel}
              </dt>
              <dd className="text-foreground tabular-nums">
                {formatJournalTimestamp(entry.createdAt, copy.locale)}
              </dd>
            </div>
            {entry.reversalOfId ? (
              <div>
                <dt className="text-xs text-muted-foreground">
                  {copy.reversalOfLabel}
                </dt>
                <dd>
                  <Button
                    type="button"
                    variant="link"
                    size="sm"
                    className="h-auto p-0"
                    onClick={() => onViewEntry?.(entry.reversalOfId!)}
                  >
                    {reversalOfNumber ?? copy.noneLabel}
                  </Button>
                </dd>
              </div>
            ) : null}
            {entry.reversedById ? (
              <div>
                <dt className="text-xs text-muted-foreground">
                  {copy.reversedByLabel}
                </dt>
                <dd>
                  <Button
                    type="button"
                    variant="link"
                    size="sm"
                    className="h-auto p-0"
                    onClick={() => onViewEntry?.(entry.reversedById!)}
                  >
                    {reversedByNumber ?? copy.noneLabel}
                  </Button>
                </dd>
              </div>
            ) : null}
          </dl>

          <section aria-label={copy.linesTitle} className="flex flex-col gap-2">
            <h2 className="text-sm font-semibold text-foreground">
              {copy.linesTitle}
            </h2>
            <div className="overflow-x-auto rounded-lg border border-border">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-border bg-muted/50 text-start">
                    <th className="px-3 py-2 text-start font-medium text-muted-foreground">
                      {copy.accountLabel}
                    </th>
                    <th className="px-3 py-2 text-start font-medium text-muted-foreground">
                      {copy.lineDescriptionLabel}
                    </th>
                    <th className="px-3 py-2 text-end font-medium text-muted-foreground">
                      {copy.debitLabel}
                    </th>
                    <th className="px-3 py-2 text-end font-medium text-muted-foreground">
                      {copy.creditLabel}
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {entry.lines.map((line) => (
                    <tr
                      key={line.id}
                      className="border-b border-border last:border-0"
                    >
                      <td className="px-3 py-2 text-foreground">
                        <span className="text-muted-foreground tabular-nums">
                          {line.accountCode}
                        </span>{" "}
                        {line.accountName}
                      </td>
                      <td className="px-3 py-2 text-muted-foreground">
                        {line.description ?? copy.noneLabel}
                      </td>
                      <td className="px-3 py-2 text-end text-foreground tabular-nums">
                        {line.debit === "0"
                          ? copy.noneLabel
                          : formatMinorAmount(
                              line.debit,
                              entry.currency,
                              copy.locale
                            )}
                      </td>
                      <td className="px-3 py-2 text-end text-foreground tabular-nums">
                        {line.credit === "0"
                          ? copy.noneLabel
                          : formatMinorAmount(
                              line.credit,
                              entry.currency,
                              copy.locale
                            )}
                      </td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr className="bg-muted/50">
                    <td className="px-3 py-2 font-medium text-foreground">
                      {copy.totalLabel}
                    </td>
                    <td className="px-3 py-2" />
                    <td className="px-3 py-2 text-end font-medium text-foreground tabular-nums">
                      {formatMinorAmount(
                        entry.totalDebit,
                        entry.currency,
                        copy.locale
                      )}
                    </td>
                    <td className="px-3 py-2 text-end font-medium text-foreground tabular-nums">
                      {formatMinorAmount(
                        entry.totalCredit,
                        entry.currency,
                        copy.locale
                      )}
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>
          </section>
        </>
      )}
    </div>
  )
}
