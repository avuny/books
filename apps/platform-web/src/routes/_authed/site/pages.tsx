import { createFileRoute, redirect } from "@tanstack/react-router"

export const Route = createFileRoute("/_authed/site/pages")({
  beforeLoad: () => {
    // /site/pages is a URL an admin can type or bookmark (#1026). Without
    // this static route it matches the editor with pageId="pages" and reads
    // as a broken page; the pages list lives at /site.
    throw redirect({ to: "/site" })
  },
})
