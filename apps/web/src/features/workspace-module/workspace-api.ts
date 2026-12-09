// The only file in this feature that knows the generated client (@/api).
import { useGetMyWorkspace } from "@/api"
import { ModeWorkspaceResponseSchema } from "@avuny/contracts/navigation"

/**
 * Reject a malformed response rather than rendering a mode list the server did not send.
 *
 * The workspace decides what a member can open, so a shape the client does not understand must fail
 * visibly instead of showing an empty or partial navigation that looks like a permission problem.
 */
export const normalizeModeWorkspace = (data: unknown) =>
  ModeWorkspaceResponseSchema.parse(data)

/**
 * The caller's modes and the selected one's content (P5, #736).
 *
 * `mode` is a request, not an authority: the server answers with the mode it actually selected and
 * says in `fallbackApplied` when it replaced the one asked for. Nothing here caches beyond the
 * moment, because the answer is per member and per permission.
 */
export function useModeWorkspace(orgId: string, mode?: string) {
  return useGetMyWorkspace(orgId, mode ? { mode } : undefined, {
    query: {
      staleTime: 0,
      refetchOnWindowFocus: true,
      retry: (count, error) => {
        const status = error.response?.status
        return status !== 403 && status !== 404 && count < 2
      },
      select: (response) => normalizeModeWorkspace(response.data),
    },
  })
}
