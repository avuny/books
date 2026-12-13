/**
 * The role editor's mode-catalog request path (#735).
 *
 * The mutator's base URL is the host root and every generated path in `apps/web/src/api/index.ts`
 * starts with `/api`, so the server's `/roles` mount is reached at `/api/roles/...`. Two capture
 * rounds answered 404 here from a missing segment, and a 404 renders as an empty catalog, so the
 * path lives on its own with a test beside it rather than inline in the hook.
 */
export function roleModeCatalogUrl(orgId: string) {
  return `/api/roles/organizations/${orgId}/roles/permissions/mode-catalog`
}
