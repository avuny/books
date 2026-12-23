import { createFileRoute } from "@tanstack/react-router"

import { SupplierCreditNoteList } from "@/features/supplier-credit-note-module"

export const Route = createFileRoute(
  "/organization/$orgId/supplier-credit-notes/"
)({
  component: SupplierCreditNotesPage,
})

function SupplierCreditNotesPage() {
  const { orgId } = Route.useParams()
  return <SupplierCreditNoteList orgId={orgId} />
}
