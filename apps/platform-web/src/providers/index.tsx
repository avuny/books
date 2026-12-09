import { useState } from "react"
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { RouterProvider, createRouter } from "@tanstack/react-router"

import { routeTree } from "@/routeTree.gen"
import { RetryingBanner } from "@/components/query-status"

import { ThemeProvider } from "@workspace/ui/providers/theme-provider"

const router = createRouter({ routeTree })

declare module "@tanstack/react-router" {
  interface Register {
    router: typeof router
  }
}

export function AppProviders() {
  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            staleTime: 30_000,
            retry: 1,
            refetchOnWindowFocus: false,
          },
        },
      })
  )

  return (
    <QueryClientProvider client={queryClient}>
      <ThemeProvider>
        <RetryingBanner />
        <RouterProvider router={router} />
      </ThemeProvider>
    </QueryClientProvider>
  )
}
