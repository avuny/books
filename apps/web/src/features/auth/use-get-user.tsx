import { useGetMe } from "@/api/index"

export const useAuthenticatedHandler = () => {
  return useGetMe({
    query: {
      queryKey: ["getAuthenticatedUser"],
      retry: 1,
      // #1343: an errored, data-less /me (signed out) must not refetch just
      // because another observer mounted. The refetch flips the query back to
      // "pending", a layout gating on isLoading unmounts its children, and the
      // child's remount refetches again - the signed-out invitation accept
      // page spun forever on that loop while its preview sat loaded. Sign-in
      // and sign-out both reload the page, so a settled signed-out answer is
      // never stranded by this; explicit refetch and invalidation still work.
      retryOnMount: false,

      // Cache settings
      staleTime: 1000 * 60 * 5, // 5 minutes
      gcTime: 1000 * 60 * 30, // 30 minutes (cache retention)
    },
  })
}
