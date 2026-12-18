// The only file in this feature that knows the generated client (@/api).
import { useGetMe, useGetMyWorkspace } from "@/api"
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
export function useModeWorkspace(
  orgId: string,
  mode?: string,
  options?: { enabled?: boolean }
) {
  return useGetMyWorkspace(orgId, mode ? { mode } : undefined, {
    query: {
      // Held back until the saved-mode preference resolves (#622 slice 4), so the shell
      // never fetches the server default first and then re-fetches the member's mode.
      enabled: options?.enabled ?? true,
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

/**
 * Who the saved-mode preference belongs to (#622 slice 4). The preference is keyed by
 * member id, so until this settles the shell must not read or write it — an unkeyed
 * preference would leak across members on a shared device. An error is not fatal: the
 * shell proceeds with no preference and the server default answers.
 */
export function useModePreferenceMember() {
  const me = useGetMe()
  return {
    memberId: me.data?.data?.id as string | undefined,
    isPending: me.isPending,
    isError: me.isError,
  }
}
