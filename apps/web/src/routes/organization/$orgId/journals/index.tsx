import { createFileRoute, useNavigate } from "@tanstack/react-router"

import { JournalEntryList } from "@/features/journal-entry-module"

export const Route = createFileRoute("/organization/$orgId/journals/")({
  component: JournalsPage,
})

function JournalsPage() {
  const { orgId } = Route.useParams()
  const navigate = useNavigate()

  return (
    <JournalEntryList
      orgId={orgId}
      onViewEntry={(entryId) =>
        navigate({
          to: "/organization/$orgId/journals/$entryId",
          params: { orgId, entryId },
        })
      }
    />
  )
}
