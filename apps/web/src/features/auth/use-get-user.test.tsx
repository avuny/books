import { renderToString } from "react-dom/server"
import { describe, expect, it, vi } from "vitest"

const captured: { options?: { query?: Record<string, unknown> } } = {}

vi.mock("@/api/index", () => ({
  useGetMe: (options: { query?: Record<string, unknown> }) => {
    captured.options = options
    return { data: undefined, isLoading: true }
  },
}))

import { useAuthenticatedHandler } from "./use-get-user"

function Probe() {
  useAuthenticatedHandler()
  return null
}

describe("useAuthenticatedHandler", () => {
  it("does not refetch an errored /me when another observer mounts (#1343)", () => {
    renderToString(<Probe />)
    expect(captured.options?.query?.retryOnMount).toBe(false)
  })

  it("keeps the shared session query key", () => {
    renderToString(<Probe />)
    expect(captured.options?.query?.queryKey).toEqual(["getAuthenticatedUser"])
  })
})
