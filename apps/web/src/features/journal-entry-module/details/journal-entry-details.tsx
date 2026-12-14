import { useTranslation } from "react-i18next"
import { parseApiError } from "@workspace/ui/lib/api-error"
import { ApiErrorState } from "@/components/query-error-state"

import { useJournalEntry } from "../journal-entry-api"
import { useJournalEntryLabels } from "../lib"
import { JournalEntryDetailsView } from "./journal-entry-details-view"

type JournalEntryDetailsProps = {
  orgId: string
  entryId: string
  onBack?: () => void
  onViewEntry?: (entryId: string) => void
}

// Composition only: strings + API behavior wired into the pure details view.
export function JournalEntryDetails({
  orgId,
  entryId,
  onBack,
  onViewEntry,
}: JournalEntryDetailsProps) {
  const { t, i18n } = useTranslation("accounting")
  const { entry, isLoading, isError, error, refetch } = useJournalEntry(
    orgId,
    entryId
  )
  const { getStatusLabel } = useJournalEntryLabels()

  // Resolve reversal links to entry numbers; ids are never shown to the reader.
  const { entry: reversalOf } = useJournalEntry(
    orgId,
    entry?.reversalOfId ?? ""
  )
  const { entry: reversedBy } = useJournalEntry(
    orgId,
    entry?.reversedById ?? ""
  )

  if (isError && !entry) {
    return (
      <div className="flex flex-col gap-4">
        <ApiErrorState
          error={error}
          onRetry={() => refetch()}
          testId="journal-entry-details-error"
        />
      </div>
    )
  }

  return (
    <JournalEntryDetailsView
      entry={entry}
      isLoading={isLoading}
      errorMessage={error ? parseApiError(error).message : null}
      copy={{
        backLabel: t("journals.details.back"),
        readOnlyNote: t("journals.readOnlyNote"),
        statusLabel: entry ? getStatusLabel(entry.status) : "",
        dateLabel: t("fields.date"),
        descriptionLabel: t("fields.description"),
        totalLabel: t("journals.details.total"),
        sourceLabel: t("journals.details.source"),
        sourceRefLabel: t("journals.details.sourceRef"),
        postedAtLabel: t("journals.details.postedAt"),
        createdAtLabel: t("details.createdAt"),
        updatedAtLabel: t("details.updatedAt"),
        reversalOfLabel: t("journals.details.reversalOf"),
        reversedByLabel: t("journals.details.reversedBy"),
        linesTitle: t("journals.details.lines"),
        accountLabel: t("fields.account"),
        debitLabel: t("fields.debit"),
        creditLabel: t("fields.credit"),
        lineDescriptionLabel: t("fields.description"),
        noneLabel: t("details.none"),
        locale: i18n.language,
      }}
      reversalOfNumber={reversalOf?.entryNumber ?? null}
      reversedByNumber={reversedBy?.entryNumber ?? null}
      onBack={onBack}
      onViewEntry={onViewEntry}
    />
  )
}
