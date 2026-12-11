/**
 * The only file in this module that knows the shape of the generated API
 * client (@/api). Everything else consumes the normalized values returned here.
 *
 * RECONCILED (Bot-007, 2026-12-11): the operationIds, DTOs and field
 * names match `packages/contracts/src/performance` (R1, branch
 * bot-007/hr-performance, head fbf81efde7970ffc2a0d3329d630e2e9ecd0ea12)
 * exactly — see the design package (#474 comment 7610796550, 28
 * endpoints) and `apps/web/src/api/model/performance.ts`. The server
 * carries the employee display name on the goal, review and feedback
 * DTOs; cycle and template names still resolve client-side
 * (`useCycleNames`, `useReviewTemplateNames`). Templates are nested
 * rows under cycles and feedback requests under reviews (D-PERF-1);
 * revisions are append-only and list-only over the API (D-PERF-8).
 * The revision list is outside the 28-endpoint inventory — the R2
 * server stage confirms the route count (see the model shim header).
 */
import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { useTranslation } from "react-i18next"
import {
  keepPreviousData,
  useInfiniteQuery,
  useQueryClient,
} from "@tanstack/react-query"
import type { PermissionSnapshot } from "@avuny/contracts"
import type { AsyncOptionsSource } from "@workspace/ui/blocks/form"

import {
  getGetFeedbackRequestQueryKey,
  getGetGoalQueryKey,
  getGetReviewCycleQueryKey,
  getGetReviewQueryKey,
  getGetReviewTemplateQueryKey,
  getListFeedbackRequestsQueryKey,
  getListGoalsQueryKey,
  getListMyGoalsQueryKey,
  getListReviewCyclesQueryKey,
  getListReviewRevisionsQueryKey,
  getListReviewTemplatesQueryKey,
  getListReviewsQueryKey,
  listReviewCycles,
  listReviewTemplates,
  useCloseReview,
  useCloseReviewCycle,
  useCreateFeedbackRequest,
  useCreateGoal,
  useCreateReview,
  useCreateReviewCycle,
  useCreateReviewTemplate,
  useDeleteFeedbackRequest,
  useDeleteGoal,
  useDeleteReview,
  useDeleteReviewCycle,
  useDeleteReviewTemplate,
  useGetFeedbackRequest,
  useGetGoal,
  useGetMyPermissions,
  useGetReview,
  useGetReviewCycle,
  useGetReviewTemplate,
  useListFeedbackRequests,
  useListGoals,
  useListMyGoals,
  useListReviewCycles,
  useListReviewRevisions,
  useListReviewTemplates,
  useListReviews,
  useUpdateFeedbackRequest,
  useUpdateGoal,
  useUpdateReview,
  useUpdateReviewCycle,
  useUpdateReviewTemplate,
} from "@/api"

import { derivePerformanceAbilities } from "./lib/performance-permissions.js"
import type {
  FeedbackRequestDto,
  FeedbackRequestScope,
  GoalDto,
  GoalScope,
  MyGoalScope,
  PerformanceAbilities,
  ReviewCycleDto,
  ReviewCycleScope,
  ReviewDto,
  ReviewRevisionDto,
  ReviewScope,
  ReviewTemplateDto,
} from "./types.js"

const NO_GOALS: GoalDto[] = []
const NO_CYCLES: ReviewCycleDto[] = []
const NO_TEMPLATES: ReviewTemplateDto[] = []
const NO_REVIEWS: ReviewDto[] = []
const NO_FEEDBACK_REQUESTS: FeedbackRequestDto[] = []
const NO_REVISIONS: ReviewRevisionDto[] = []

export function normalizeStatement(s: {
  effect?: string
  resource: string
  action: string
  resourceId?: string
}): PermissionSnapshot["statements"][number] {
  return {
    effect: s.effect === "deny" ? ("deny" as const) : ("allow" as const),
    resource: s.resource as PermissionSnapshot["statements"][number]["resource"],
    action: s.action as PermissionSnapshot["statements"][number]["action"],
    resourceId: s.resourceId ?? "*",
  }
}

/* -------------------------------- queries -------------------------------- */

export interface GoalListParams {
  page: number // 1-based
  pageSize: number
  scope: GoalScope
  search: string
  employeeId?: string
  cycleId?: string
}

export function useGoalListQuery(
  orgId: string,
  { page, pageSize, scope, search, employeeId, cycleId }: GoalListParams,
) {
  const trimmed = search.trim()
  const query = useListGoals(
    orgId,
    {
      page,
      pageSize,
      status: scope === "all" ? undefined : scope,
      search: trimmed ? trimmed : undefined,
      employeeId: employeeId || undefined,
      cycleId: cycleId || undefined,
    },
    { query: { placeholderData: keepPreviousData } },
  )

  const responseData = query.data?.data
  const normalizedItems = useMemo(
    () =>
      responseData?.items
        ? (responseData.items as unknown as GoalDto[])
        : NO_GOALS,
    [responseData],
  )

  return {
    goals: normalizedItems,
    total: responseData?.total ?? 0,
    isLoading: query.isLoading,
    isError: query.isError,
    error: query.error,
    refetch: query.refetch,
  }
}

export function useGoal(orgId: string, goalId: string) {
  const query = useGetGoal(orgId, goalId, {
    query: { enabled: Boolean(orgId) && Boolean(goalId) },
  })
  const goal = query.data?.data as GoalDto | undefined
  return {
    goal: goal ?? null,
    isLoading: query.isLoading,
    isError: query.isError,
    error: query.error,
  }
}

export interface MyGoalsParams {
  page: number // 1-based
  pageSize: number
  scope: MyGoalScope
}

export function useMyGoalsQuery(
  orgId: string,
  { page, pageSize, scope }: MyGoalsParams,
) {
  const query = useListMyGoals(
    orgId,
    {
      page,
      pageSize,
      status: scope === "all" ? undefined : scope,
    },
    { query: { placeholderData: keepPreviousData } },
  )
  const responseData = query.data?.data
  const normalizedItems = useMemo(
    () =>
      responseData?.items
        ? (responseData.items as unknown as GoalDto[])
        : NO_GOALS,
    [responseData],
  )
  return {
    goals: normalizedItems,
    total: responseData?.total ?? 0,
    isLoading: query.isLoading,
    isError: query.isError,
    error: query.error,
    refetch: query.refetch,
  }
}

export interface ReviewCycleListParams {
  page: number // 1-based
  pageSize: number
  scope: ReviewCycleScope
  search: string
}

export function useReviewCycleListQuery(
  orgId: string,
  { page, pageSize, scope, search }: ReviewCycleListParams,
) {
  const trimmed = search.trim()
  const query = useListReviewCycles(
    orgId,
    {
      page,
      pageSize,
      status: scope === "all" ? undefined : scope,
      search: trimmed ? trimmed : undefined,
    },
    { query: { placeholderData: keepPreviousData } },
  )

  const responseData = query.data?.data
  const normalizedItems = useMemo(
    () =>
      responseData?.items
        ? (responseData.items as unknown as ReviewCycleDto[])
        : NO_CYCLES,
    [responseData],
  )

  return {
    cycles: normalizedItems,
    total: responseData?.total ?? 0,
    isLoading: query.isLoading,
    isError: query.isError,
    error: query.error,
    refetch: query.refetch,
  }
}

export function useReviewCycle(orgId: string, cycleId: string) {
  const query = useGetReviewCycle(orgId, cycleId, {
    query: { enabled: Boolean(orgId) && Boolean(cycleId) },
  })
  const cycle = query.data?.data as ReviewCycleDto | undefined
  return {
    cycle: cycle ?? null,
    isLoading: query.isLoading,
    isError: query.isError,
    error: query.error,
  }
}

export function useReviewTemplateListQuery(
  orgId: string,
  cycleId: string,
  page = 1,
  pageSize = 100,
  search = "",
) {
  const trimmed = search.trim()
  const query = useListReviewTemplates(
    orgId,
    cycleId,
    {
      page,
      pageSize,
      search: trimmed ? trimmed : undefined,
    },
    { query: { placeholderData: keepPreviousData } },
  )
  const responseData = query.data?.data
  const normalizedItems = useMemo(
    () =>
      responseData?.items
        ? (responseData.items as unknown as ReviewTemplateDto[])
        : NO_TEMPLATES,
    [responseData],
  )
  return {
    templates: normalizedItems,
    total: responseData?.total ?? 0,
    isLoading: query.isLoading,
    isError: query.isError,
    error: query.error,
  }
}

export function useReviewTemplate(
  orgId: string,
  cycleId: string,
  templateId: string,
) {
  const query = useGetReviewTemplate(orgId, cycleId, templateId, {
    query: {
      enabled: Boolean(orgId) && Boolean(cycleId) && Boolean(templateId),
    },
  })
  const template = query.data?.data as ReviewTemplateDto | undefined
  return {
    template: template ?? null,
    isLoading: query.isLoading,
    isError: query.isError,
    error: query.error,
  }
}

export interface ReviewListParams {
  page: number // 1-based
  pageSize: number
  scope: ReviewScope
  cycleId?: string
  employeeId?: string
}

export function useReviewListQuery(
  orgId: string,
  { page, pageSize, scope, cycleId, employeeId }: ReviewListParams,
) {
  const query = useListReviews(
    orgId,
    {
      page,
      pageSize,
      status: scope === "all" ? undefined : scope,
      cycleId: cycleId || undefined,
      employeeId: employeeId || undefined,
    },
    { query: { placeholderData: keepPreviousData } },
  )

  const responseData = query.data?.data
  const normalizedItems = useMemo(
    () =>
      responseData?.items
        ? (responseData.items as unknown as ReviewDto[])
        : NO_REVIEWS,
    [responseData],
  )

  return {
    reviews: normalizedItems,
    total: responseData?.total ?? 0,
    isLoading: query.isLoading,
    isError: query.isError,
    error: query.error,
    refetch: query.refetch,
  }
}

export function useReview(orgId: string, reviewId: string) {
  const query = useGetReview(orgId, reviewId, {
    query: { enabled: Boolean(orgId) && Boolean(reviewId) },
  })
  const review = query.data?.data as ReviewDto | undefined
  return {
    review: review ?? null,
    isLoading: query.isLoading,
    isError: query.isError,
    error: query.error,
  }
}

export interface FeedbackRequestListParams {
  page: number // 1-based
  pageSize: number
  scope: FeedbackRequestScope
}

export function useFeedbackRequestListQuery(
  orgId: string,
  reviewId: string,
  { page, pageSize, scope }: FeedbackRequestListParams,
) {
  const query = useListFeedbackRequests(
    orgId,
    reviewId,
    {
      page,
      pageSize,
      status: scope === "all" ? undefined : scope,
    },
    { query: { placeholderData: keepPreviousData } },
  )
  const responseData = query.data?.data
  const normalizedItems = useMemo(
    () =>
      responseData?.items
        ? (responseData.items as unknown as FeedbackRequestDto[])
        : NO_FEEDBACK_REQUESTS,
    [responseData],
  )
  return {
    requests: normalizedItems,
    total: responseData?.total ?? 0,
    isLoading: query.isLoading,
    isError: query.isError,
    error: query.error,
  }
}

export function useFeedbackRequest(
  orgId: string,
  reviewId: string,
  requestId: string,
) {
  const query = useGetFeedbackRequest(orgId, reviewId, requestId, {
    query: {
      enabled: Boolean(orgId) && Boolean(reviewId) && Boolean(requestId),
    },
  })
  const request = query.data?.data as FeedbackRequestDto | undefined
  return {
    request: request ?? null,
    isLoading: query.isLoading,
    isError: query.isError,
    error: query.error,
  }
}

export function useReviewRevisionListQuery(
  orgId: string,
  reviewId: string,
  page = 1,
  pageSize = 100,
) {
  const query = useListReviewRevisions(
    orgId,
    reviewId,
    { page, pageSize },
    { query: { placeholderData: keepPreviousData } },
  )
  const responseData = query.data?.data
  const normalizedItems = useMemo(
    () =>
      responseData?.items
        ? (responseData.items as unknown as ReviewRevisionDto[])
        : NO_REVISIONS,
    [responseData],
  )
  return {
    revisions: normalizedItems,
    total: responseData?.total ?? 0,
    isLoading: query.isLoading,
    isError: query.isError,
    error: query.error,
  }
}

/** What the signed-in user may do; used ONLY to show/hide UI. */
export function usePerformanceAbilities(orgId: string): PerformanceAbilities {
  const query = useGetMyPermissions(orgId)
  const snapshot = query.data?.data
  return useMemo(() => {
    if (!snapshot) {
      return {
        canListGoals: false,
        canCreateGoal: false,
        canReadGoal: false,
        canUpdateGoal: false,
        canDeleteGoal: false,
        canListReviewCycles: false,
        canCreateReviewCycle: false,
        canReadReviewCycle: false,
        canUpdateReviewCycle: false,
        canDeleteReviewCycle: false,
        canCloseReviewCycle: false,
        canListReviewTemplates: false,
        canCreateReviewTemplate: false,
        canUpdateReviewTemplate: false,
        canDeleteReviewTemplate: false,
        canListReviews: false,
        canCreateReview: false,
        canReadReview: false,
        canUpdateReview: false,
        canDeleteReview: false,
        canCloseReview: false,
        canReadAllReviews: false,
        canListFeedbackRequests: false,
        canCreateFeedbackRequest: false,
        canDeleteFeedbackRequest: false,
      }
    }
    const s: PermissionSnapshot = {
      isOwner: snapshot.isOwner,
      statements: snapshot.statements.map(normalizeStatement),
    }
    return derivePerformanceAbilities(s)
  }, [snapshot])
}

/**
 * Cycle display names in the UI locale. First page only; a cycle
 * outside it falls back to the `unknownCycle` copy.
 */
export function useCycleNames(orgId: string): {
  getCycleName: (cycleId: string) => string | null
} {
  const query = useListReviewCycles(
    orgId,
    { page: 1, pageSize: 100 },
    { query: { placeholderData: keepPreviousData } },
  )
  const byId = useMemo(() => {
    const map = new Map<string, string>()
    for (const item of (query.data?.data.items ?? []) as ReviewCycleDto[]) {
      map.set(item.id, item.name)
    }
    return map
  }, [query.data])
  const getCycleName = useCallback(
    (cycleId: string) => byId.get(cycleId) ?? null,
    [byId],
  )
  return { getCycleName }
}

/**
 * Template display names for one cycle. First page only; a template
 * outside it falls back to the `unknownTemplate` copy.
 */
export function useReviewTemplateNames(
  orgId: string,
  cycleId: string,
): {
  getReviewTemplateName: (templateId: string) => string | null
} {
  const query = useListReviewTemplates(
    orgId,
    cycleId,
    { page: 1, pageSize: 100 },
    { query: { placeholderData: keepPreviousData, enabled: Boolean(cycleId) } },
  )
  const byId = useMemo(() => {
    const map = new Map<string, string>()
    for (const item of (query.data?.data.items ?? []) as ReviewTemplateDto[]) {
      map.set(item.id, item.name)
    }
    return map
  }, [query.data])
  const getReviewTemplateName = useCallback(
    (templateId: string) => byId.get(templateId) ?? null,
    [byId],
  )
  return { getReviewTemplateName }
}

const REVIEW_CYCLE_OPTIONS_PAGE_SIZE = 20

/**
 * Review cycles as an async combobox source (goal form cycle picker,
 * review form cycle picker). Offset-paginated over `listReviewCycles`
 * — there is no server options endpoint. Mirrors the onboarding
 * template-options source: debounced search, nothing fetched until
 * the list is first opened.
 */
export function useReviewCycleOptions(orgId: string): AsyncOptionsSource {
  const { i18n } = useTranslation("performance")
  const locale = i18n.language.startsWith("ar") ? "ar" : "en"
  const [open, setOpen] = useState(false)
  const [search, setSearch] = useState("")
  const [committed, setCommitted] = useState("")
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)

  const onSearchChange = useCallback((text: string) => {
    const next = text.trim()
    setSearch(next)
    clearTimeout(timer.current)
    if (next === "") setCommitted("")
    else timer.current = setTimeout(() => setCommitted(next), 300)
  }, [])

  useEffect(() => () => clearTimeout(timer.current), [])

  const onOpenChange = useCallback(
    (next: boolean) => {
      setOpen(next)
      if (!next) onSearchChange("")
    },
    [onSearchChange],
  )

  const query = useInfiniteQuery({
    queryKey: [
      ...getListReviewCyclesQueryKey(orgId),
      "review-cycle-options",
      { search: committed, locale },
    ],
    queryFn: async ({ pageParam, signal }) => {
      const res = await listReviewCycles(
        orgId,
        {
          page: pageParam,
          pageSize: REVIEW_CYCLE_OPTIONS_PAGE_SIZE,
          search: committed || undefined,
        },
        { signal },
      )
      return res.data
    },
    initialPageParam: 1,
    getNextPageParam: (lastPage, allPages) => {
      const total = lastPage?.total ?? 0
      const loaded = allPages.reduce(
        (count, page) => count + (page?.items.length ?? 0),
        0,
      )
      return loaded < total ? allPages.length + 1 : undefined
    },
    enabled: open,
  })

  const options = useMemo(
    () =>
      (query.data?.pages ?? []).flatMap((page) =>
        (page?.items ?? []).map((item) => ({
          id: item.id,
          name: item.name,
        })),
      ),
    [query.data],
  )

  return {
    onOpenChange,
    search,
    onSearchChange,
    options,
    isLoading: query.isLoading,
    isFetchingNextPage: query.isFetchingNextPage,
    hasNextPage: query.hasNextPage,
    fetchNextPage: query.fetchNextPage,
    isSearching: search !== committed || query.isPlaceholderData,
    isError: query.isError,
    retry: () => void query.refetch(),
  }
}

const REVIEW_TEMPLATE_OPTIONS_PAGE_SIZE = 20

/**
 * Review templates of one cycle as an async combobox source (cycle
 * form template picker). Offset-paginated over `listReviewTemplates`
 * for the cycle — there is no server options endpoint. Nothing is
 * fetched until the list is first opened, and nothing without a cycle.
 */
export function useReviewTemplateOptions(
  orgId: string,
  cycleId: string,
): AsyncOptionsSource {
  const { i18n } = useTranslation("performance")
  const locale = i18n.language.startsWith("ar") ? "ar" : "en"
  const [open, setOpen] = useState(false)
  const [search, setSearch] = useState("")
  const [committed, setCommitted] = useState("")
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)

  const onSearchChange = useCallback((text: string) => {
    const next = text.trim()
    setSearch(next)
    clearTimeout(timer.current)
    if (next === "") setCommitted("")
    else timer.current = setTimeout(() => setCommitted(next), 300)
  }, [])

  useEffect(() => () => clearTimeout(timer.current), [])

  const onOpenChange = useCallback(
    (next: boolean) => {
      setOpen(next)
      if (!next) onSearchChange("")
    },
    [onSearchChange],
  )

  const query = useInfiniteQuery({
    queryKey: [
      ...getListReviewTemplatesQueryKey(orgId, cycleId),
      "review-template-options",
      { search: committed, locale },
    ],
    queryFn: async ({ pageParam, signal }) => {
      const res = await listReviewTemplates(
        orgId,
        cycleId,
        {
          page: pageParam,
          pageSize: REVIEW_TEMPLATE_OPTIONS_PAGE_SIZE,
          search: committed || undefined,
        },
        { signal },
      )
      return res.data
    },
    initialPageParam: 1,
    getNextPageParam: (lastPage, allPages) => {
      const total = lastPage?.total ?? 0
      const loaded = allPages.reduce(
        (count, page) => count + (page?.items.length ?? 0),
        0,
      )
      return loaded < total ? allPages.length + 1 : undefined
    },
    enabled: open && Boolean(cycleId),
  })

  const options = useMemo(
    () =>
      (query.data?.pages ?? []).flatMap((page) =>
        (page?.items ?? []).map((item) => ({
          id: item.id,
          name: item.name,
        })),
      ),
    [query.data],
  )

  return {
    onOpenChange,
    search,
    onSearchChange,
    options,
    isLoading: query.isLoading,
    isFetchingNextPage: query.isFetchingNextPage,
    hasNextPage: query.hasNextPage,
    fetchNextPage: query.fetchNextPage,
    isSearching: search !== committed || query.isPlaceholderData,
    isError: query.isError,
    retry: () => void query.refetch(),
  }
}

/* ------------------------------ mutations ------------------------------ */

function useInvalidatePerformance(orgId: string) {
  const queryClient = useQueryClient()
  return useCallback(
    (cycleId?: string, reviewId?: string, goalId?: string) =>
      Promise.all([
        queryClient.invalidateQueries({
          queryKey: getListGoalsQueryKey(orgId),
        }),
        queryClient.invalidateQueries({
          queryKey: getListMyGoalsQueryKey(orgId),
        }),
        queryClient.invalidateQueries({
          queryKey: getListReviewCyclesQueryKey(orgId),
        }),
        queryClient.invalidateQueries({
          queryKey: getListReviewsQueryKey(orgId),
        }),
        goalId
          ? queryClient.invalidateQueries({
              queryKey: getGetGoalQueryKey(orgId, goalId),
            })
          : Promise.resolve(),
        cycleId
          ? queryClient.invalidateQueries({
              queryKey: getGetReviewCycleQueryKey(orgId, cycleId),
            })
          : Promise.resolve(),
        cycleId
          ? queryClient.invalidateQueries({
              queryKey: getListReviewTemplatesQueryKey(orgId, cycleId),
            })
          : Promise.resolve(),
        reviewId
          ? queryClient.invalidateQueries({
              queryKey: getGetReviewQueryKey(orgId, reviewId),
            })
          : Promise.resolve(),
        reviewId
          ? queryClient.invalidateQueries({
              queryKey: getListFeedbackRequestsQueryKey(orgId, reviewId),
            })
          : Promise.resolve(),
        reviewId
          ? queryClient.invalidateQueries({
              queryKey: getListReviewRevisionsQueryKey(orgId, reviewId),
            })
          : Promise.resolve(),
      ]),
    [queryClient, orgId],
  )
}

/** `mutateAsync({ orgId, data })` — a goal is created DRAFT. */
export function useCreateGoalMutation(orgId: string) {
  const invalidate = useInvalidatePerformance(orgId)
  return useCreateGoal({ mutation: { onSuccess: () => invalidate() } })
}

/** `mutateAsync({ orgId, goalId, data })` — status moves through PATCH (D-PERF-17). */
export function useUpdateGoalMutation(orgId: string) {
  const invalidate = useInvalidatePerformance(orgId)
  return useUpdateGoal({
    mutation: {
      onSuccess: (_res, vars) => invalidate(undefined, undefined, vars.goalId),
    },
  })
}

/** `mutateAsync({ orgId, goalId })` — DRAFT only. */
export function useDeleteGoalMutation(orgId: string) {
  const invalidate = useInvalidatePerformance(orgId)
  return useDeleteGoal({ mutation: { onSuccess: () => invalidate() } })
}

/** `mutateAsync({ orgId, data })` — a cycle is created DRAFT. */
export function useCreateReviewCycleMutation(orgId: string) {
  const invalidate = useInvalidatePerformance(orgId)
  return useCreateReviewCycle({ mutation: { onSuccess: () => invalidate() } })
}

/** `mutateAsync({ orgId, cycleId, data })` — status moves through PATCH (D-PERF-17); a CLOSED cycle refuses edits (R2). */
export function useUpdateReviewCycleMutation(orgId: string) {
  const invalidate = useInvalidatePerformance(orgId)
  return useUpdateReviewCycle({
    mutation: {
      onSuccess: (_res, vars) => invalidate(vars.cycleId),
    },
  })
}

/** `mutateAsync({ orgId, cycleId })` — refused while reviews exist (409). */
export function useDeleteReviewCycleMutation(orgId: string) {
  const invalidate = useInvalidatePerformance(orgId)
  return useDeleteReviewCycle({ mutation: { onSuccess: () => invalidate() } })
}

/** `mutateAsync({ orgId, cycleId })` — OPEN → CLOSED; requires all its reviews CLOSED first (D-PERF-4). */
export function useCloseReviewCycleMutation(orgId: string) {
  const invalidate = useInvalidatePerformance(orgId)
  return useCloseReviewCycle({
    mutation: {
      onSuccess: (_res, vars) => invalidate(vars.cycleId),
    },
  })
}

/** `mutateAsync({ orgId, cycleId, data })` — templates nest under their cycle (D-PERF-1). */
export function useCreateReviewTemplateMutation(orgId: string) {
  const invalidate = useInvalidatePerformance(orgId)
  return useCreateReviewTemplate({
    mutation: {
      onSuccess: (_res, vars) => invalidate(vars.cycleId),
    },
  })
}

/** `mutateAsync({ orgId, cycleId, templateId, data })` — running reviews keep their snapshot. */
export function useUpdateReviewTemplateMutation(orgId: string) {
  const invalidate = useInvalidatePerformance(orgId)
  return useUpdateReviewTemplate({
    mutation: {
      onSuccess: (_res, vars) => invalidate(vars.cycleId),
    },
  })
}

/** `mutateAsync({ orgId, cycleId, templateId })` */
export function useDeleteReviewTemplateMutation(orgId: string) {
  const invalidate = useInvalidatePerformance(orgId)
  return useDeleteReviewTemplate({
    mutation: {
      onSuccess: (_res, vars) => invalidate(vars.cycleId),
    },
  })
}

/** `mutateAsync({ orgId, data })` — the employee must be ACTIVE (D-PERF-10); sections + rating scale snapshot from the template. */
export function useCreateReviewMutation(orgId: string) {
  const invalidate = useInvalidatePerformance(orgId)
  return useCreateReview({ mutation: { onSuccess: () => invalidate() } })
}

/** `mutateAsync({ orgId, reviewId, data })` — status moves through PATCH (D-PERF-17); a CLOSED review refuses edits (R2). */
export function useUpdateReviewMutation(orgId: string) {
  const invalidate = useInvalidatePerformance(orgId)
  return useUpdateReview({
    mutation: {
      onSuccess: (_res, vars) => invalidate(undefined, vars.reviewId),
    },
  })
}

/** `mutateAsync({ orgId, reviewId })` — never for a CLOSED review or a review in a CLOSED cycle (D-PERF-2). */
export function useDeleteReviewMutation(orgId: string) {
  const invalidate = useInvalidatePerformance(orgId)
  return useDeleteReview({ mutation: { onSuccess: () => invalidate() } })
}

/** `mutateAsync({ orgId, reviewId })` — REVIEWED → CLOSED; enforces R1 (weights total 10000 bps, D-PERF-13). */
export function useCloseReviewMutation(orgId: string) {
  const invalidate = useInvalidatePerformance(orgId)
  return useCloseReview({
    mutation: {
      onSuccess: (_res, vars) => invalidate(undefined, vars.reviewId),
    },
  })
}

/** `mutateAsync({ orgId, reviewId, data })` — created by HR or the manager while the review is IN_PROGRESS. */
export function useCreateFeedbackRequestMutation(orgId: string) {
  const invalidate = useInvalidatePerformance(orgId)
  return useCreateFeedbackRequest({
    mutation: {
      onSuccess: (_res, vars) => invalidate(undefined, vars.reviewId),
    },
  })
}

/** `mutateAsync({ orgId, reviewId, requestId, data })` — responding is a PATCH: status INVITED → SUBMITTED carries the response (D-PERF-17). Only the respondent submits. */
export function useUpdateFeedbackRequestMutation(orgId: string) {
  const invalidate = useInvalidatePerformance(orgId)
  return useUpdateFeedbackRequest({
    mutation: {
      onSuccess: (_res, vars) => invalidate(undefined, vars.reviewId),
    },
  })
}

/** `mutateAsync({ orgId, reviewId, requestId })` */
export function useDeleteFeedbackRequestMutation(orgId: string) {
  const invalidate = useInvalidatePerformance(orgId)
  return useDeleteFeedbackRequest({
    mutation: {
      onSuccess: (_res, vars) => invalidate(undefined, vars.reviewId),
    },
  })
}
