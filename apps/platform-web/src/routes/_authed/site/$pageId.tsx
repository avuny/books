import { createFileRoute } from "@tanstack/react-router"

import { PageEditor } from "@/features/platform-site-module"

export const Route = createFileRoute("/_authed/site/$pageId")({
  component: PageEditorRoute,
})

function PageEditorRoute() {
  const { pageId } = Route.useParams()

  return <PageEditor pageId={pageId} />
}
