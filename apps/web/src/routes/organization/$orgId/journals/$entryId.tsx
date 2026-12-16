import { createFileRoute, useNavigate } from "@tanstack/react-router"

import { JournalEntryDetails } from "@/features/journal-entry-module"

export const Route = createFileRoute("/organization/$orgId/journals/$entryId")({
  component: JournalEntryDetailsPage,
})

function JournalEntryDetailsPage() {
  const { orgId, entryId } = Route.useParams()
  const navigate = useNavigate()

  return (
    <JournalEntryDetails
      orgId={orgId}
      entryId={entryId}
      onBack={() =>
        navigate({
          to: "/organization/$orgId/journals",
          params: { orgId },
        })
      }
      onViewEntry={(nextEntryId) =>
        navigate({
          to: "/organization/$orgId/journals/$entryId",
          params: { orgId, entryId: nextEntryId },
        })
      }
    />
  )
}
