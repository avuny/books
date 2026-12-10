/**
 * The only file in this module that knows the shape of the generated API
 * client (@/api). Everything else consumes the normalized values returned here.
 *
 * RECONCILED (Bot-007, 2026-12-10): the operationIds, DTOs and field
 * names match `packages/contracts/src/onboarding` (R1, branch
 * bot-007/hr-onboarding, head 95dc1988) exactly — see
 * `r2/endpoints.md` (38 endpoints). The server sends no denormalized
 * employee / template names: display names resolve client-side
 * (`useEmployeeNames` / `useTemplateNames`).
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
  getGetAssetHandoverQueryKey,
  getGetChecklistInstanceItemQueryKey,
  getGetChecklistInstanceQueryKey,
  getGetChecklistTemplateItemQueryKey,
  getGetChecklistTemplateQueryKey,
  getGetFinalSettlementLineQueryKey,
  getGetFinalSettlementQueryKey,
  getGetMySidebarQueryKey,
  getListAssetHandoversQueryKey,
  getListChecklistInstanceItemsQueryKey,
  getListChecklistInstancesQueryKey,
  getListChecklistTemplateItemsQueryKey,
  getListChecklistTemplatesQueryKey,
  getListFinalSettlementLinesQueryKey,
  getListFinalSettlementsQueryKey,
  getListMyChecklistTasksQueryKey,
  listChecklistTemplates,
  useApproveFinalSettlement,
  useCancelChecklistInstance,
  useCompleteAssetHandover,
  useCompleteChecklistInstanceItem,
  useCreateAssetHandover,
  useCreateChecklistInstance,
  useCreateChecklistTemplate,
  useCreateChecklistTemplateItem,
  useCreateFinalSettlement,
  useCreateFinalSettlementLine,
  useDeleteChecklistInstance,
  useDeleteChecklistTemplate,
  useDeleteChecklistTemplateItem,
  useDeleteFinalSettlement,
  useDeleteFinalSettlementLine,
  useEmployeeOptions,
  useGetAssetHandover,
  useGetChecklistInstance,
  useGetChecklistInstanceItem,
  useGetChecklistTemplate,
  useGetChecklistTemplateItem,
  useGetFinalSettlement,
  useGetFinalSettlementLine,
  useGetMyPermissions,
  useGetMySidebar,
  useListAssetHandovers,
  useListChecklistInstanceItems,
  useListChecklistInstances,
  useListChecklistTemplateItems,
  useListChecklistTemplates,
  useListFinalSettlementLines,
  useListFinalSettlements,
  useListMyChecklistTasks,
  usePostFinalSettlement,
  useReopenChecklistInstanceItem,
  useReviewFinalSettlement,
  useSkipChecklistInstanceItem,
  useUpdateChecklistInstance,
  useUpdateChecklistTemplate,
  useUpdateChecklistTemplateItem,
  useUpdateFinalSettlementLine,
} from "@/api"

import { deriveOnboardingAbilities } from "./lib/onboarding-permissions.js"
import type {
  AssetHandoverDto,
  ChecklistInstanceDto,
  ChecklistInstanceItemDto,
  ChecklistInstanceScope,
  ChecklistTemplateDto,
  ChecklistTemplateItemDto,
  ChecklistTemplateScope,
  FinalSettlementDto,
  FinalSettlementLineDto,
  FinalSettlementListItemDto,
  FinalSettlementScope,
  MyChecklistTaskDto,
  MyChecklistTaskScope,
  OnboardingAbilities,
} from "./types.js"

const NO_TEMPLATES: ChecklistTemplateDto[] = []
const NO_TEMPLATE_ITEMS: ChecklistTemplateItemDto[] = []
const NO_INSTANCES: ChecklistInstanceDto[] = []
const NO_INSTANCE_ITEMS: ChecklistInstanceItemDto[] = []
const NO_MY_TASKS: MyChecklistTaskDto[] = []
const NO_HANDOVERS: AssetHandoverDto[] = []
const NO_SETTLEMENTS: FinalSettlementListItemDto[] = []
const NO_LINES: FinalSettlementLineDto[] = []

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

export interface ChecklistTemplateListParams {
  page: number // 1-based
  pageSize: number
  scope: ChecklistTemplateScope
  search: string
}

export function useChecklistTemplateListQuery(
  orgId: string,
  { page, pageSize, scope, search }: ChecklistTemplateListParams,
) {
  const trimmed = search.trim()
  const query = useListChecklistTemplates(
    orgId,
    {
      page,
      pageSize,
      type: scope === "all" ? undefined : scope,
      search: trimmed ? trimmed : undefined,
    },
    { query: { placeholderData: keepPreviousData } },
  )

  const responseData = query.data?.data
  const normalizedItems = useMemo(
    () =>
      responseData?.items
        ? (responseData.items as unknown as ChecklistTemplateDto[])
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

export function useChecklistTemplate(orgId: string, templateId: string) {
  const query = useGetChecklistTemplate(orgId, templateId, {
    query: { enabled: Boolean(orgId) && Boolean(templateId) },
  })
  const template = query.data?.data as ChecklistTemplateDto | undefined
  return {
    template: template ?? null,
    isLoading: query.isLoading,
    isError: query.isError,
    error: query.error,
  }
}

export function useChecklistTemplateItemListQuery(
  orgId: string,
  templateId: string,
  page = 1,
  pageSize = 100,
) {
  const query = useListChecklistTemplateItems(
    orgId,
    templateId,
    { page, pageSize },
    { query: { placeholderData: keepPreviousData } },
  )
  const responseData = query.data?.data
  const normalizedItems = useMemo(
    () =>
      responseData?.items
        ? (responseData.items as unknown as ChecklistTemplateItemDto[])
        : NO_TEMPLATE_ITEMS,
    [responseData],
  )
  return {
    items: normalizedItems,
    total: responseData?.total ?? 0,
    isLoading: query.isLoading,
    isError: query.isError,
    error: query.error,
  }
}

export function useChecklistTemplateItem(
  orgId: string,
  templateId: string,
  itemId: string,
) {
  const query = useGetChecklistTemplateItem(orgId, templateId, itemId, {
    query: { enabled: Boolean(orgId) && Boolean(templateId) && Boolean(itemId) },
  })
  const item = query.data?.data as ChecklistTemplateItemDto | undefined
  return {
    item: item ?? null,
    isLoading: query.isLoading,
    isError: query.isError,
    error: query.error,
  }
}

export interface ChecklistInstanceListParams {
  page: number // 1-based
  pageSize: number
  scope: ChecklistInstanceScope
  employeeId?: string
  templateId?: string
}

export function useChecklistInstanceListQuery(
  orgId: string,
  { page, pageSize, scope, employeeId, templateId }: ChecklistInstanceListParams,
) {
  const query = useListChecklistInstances(
    orgId,
    {
      page,
      pageSize,
      status: scope === "all" ? undefined : scope,
      employeeId: employeeId || undefined,
      templateId: templateId || undefined,
    },
    { query: { placeholderData: keepPreviousData } },
  )

  const responseData = query.data?.data
  const normalizedItems = useMemo(
    () =>
      responseData?.items
        ? (responseData.items as unknown as ChecklistInstanceDto[])
        : NO_INSTANCES,
    [responseData],
  )

  return {
    instances: normalizedItems,
    total: responseData?.total ?? 0,
    isLoading: query.isLoading,
    isError: query.isError,
    error: query.error,
  }
}

export function useChecklistInstance(orgId: string, instanceId: string) {
  const query = useGetChecklistInstance(orgId, instanceId, {
    query: { enabled: Boolean(orgId) && Boolean(instanceId) },
  })
  const instance = query.data?.data as ChecklistInstanceDto | undefined
  return {
    instance: instance ?? null,
    isLoading: query.isLoading,
    isError: query.isError,
    error: query.error,
  }
}

export function useChecklistInstanceItemListQuery(
  orgId: string,
  instanceId: string,
  page = 1,
  pageSize = 100,
) {
  const query = useListChecklistInstanceItems(
    orgId,
    instanceId,
    { page, pageSize },
    { query: { placeholderData: keepPreviousData } },
  )
  const responseData = query.data?.data
  const normalizedItems = useMemo(
    () =>
      responseData?.items
        ? (responseData.items as unknown as ChecklistInstanceItemDto[])
        : NO_INSTANCE_ITEMS,
    [responseData],
  )
  return {
    items: normalizedItems,
    total: responseData?.total ?? 0,
    isLoading: query.isLoading,
    isError: query.isError,
    error: query.error,
  }
}

export function useChecklistInstanceItem(
  orgId: string,
  instanceId: string,
  itemId: string,
) {
  const query = useGetChecklistInstanceItem(orgId, instanceId, itemId, {
    query: { enabled: Boolean(orgId) && Boolean(instanceId) && Boolean(itemId) },
  })
  const item = query.data?.data as ChecklistInstanceItemDto | undefined
  return {
    item: item ?? null,
    isLoading: query.isLoading,
    isError: query.isError,
    error: query.error,
  }
}

export interface MyChecklistTasksParams {
  page: number // 1-based
  pageSize: number
  scope: MyChecklistTaskScope
}

export function useMyChecklistTasksQuery(
  orgId: string,
  { page, pageSize, scope }: MyChecklistTasksParams,
) {
  const query = useListMyChecklistTasks(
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
        ? (responseData.items as unknown as MyChecklistTaskDto[])
        : NO_MY_TASKS,
    [responseData],
  )
  return {
    tasks: normalizedItems,
    total: responseData?.total ?? 0,
    isLoading: query.isLoading,
    isError: query.isError,
    error: query.error,
  }
}

export function useAssetHandoverListQuery(
  orgId: string,
  instanceId: string,
  page = 1,
  pageSize = 100,
) {
  const query = useListAssetHandovers(
    orgId,
    instanceId,
    { page, pageSize },
    { query: { placeholderData: keepPreviousData } },
  )
  const responseData = query.data?.data
  const normalizedItems = useMemo(
    () =>
      responseData?.items
        ? (responseData.items as unknown as AssetHandoverDto[])
        : NO_HANDOVERS,
    [responseData],
  )
  return {
    handovers: normalizedItems,
    total: responseData?.total ?? 0,
    isLoading: query.isLoading,
    isError: query.isError,
    error: query.error,
  }
}

export function useAssetHandover(
  orgId: string,
  instanceId: string,
  handoverId: string,
) {
  const query = useGetAssetHandover(orgId, instanceId, handoverId, {
    query: { enabled: Boolean(orgId) && Boolean(instanceId) && Boolean(handoverId) },
  })
  const handover = query.data?.data as AssetHandoverDto | undefined
  return {
    handover: handover ?? null,
    isLoading: query.isLoading,
    isError: query.isError,
    error: query.error,
  }
}

export interface FinalSettlementListParams {
  page: number // 1-based
  pageSize: number
  scope: FinalSettlementScope
  employeeId?: string
}

export function useFinalSettlementListQuery(
  orgId: string,
  { page, pageSize, scope, employeeId }: FinalSettlementListParams,
) {
  const query = useListFinalSettlements(
    orgId,
    {
      page,
      pageSize,
      status: scope === "all" ? undefined : scope,
      employeeId: employeeId || undefined,
    },
    { query: { placeholderData: keepPreviousData } },
  )

  const responseData = query.data?.data
  const normalizedItems = useMemo(
    () =>
      responseData?.items
        ? (responseData.items as unknown as FinalSettlementListItemDto[])
        : NO_SETTLEMENTS,
    [responseData],
  )

  return {
    settlements: normalizedItems,
    total: responseData?.total ?? 0,
    isLoading: query.isLoading,
    isError: query.isError,
    error: query.error,
  }
}

export function useFinalSettlement(orgId: string, settlementId: string) {
  const query = useGetFinalSettlement(orgId, settlementId, {
    query: { enabled: Boolean(orgId) && Boolean(settlementId) },
  })
  const settlement = query.data?.data as FinalSettlementDto | undefined
  return {
    settlement: settlement ?? null,
    isLoading: query.isLoading,
    isError: query.isError,
    error: query.error,
  }
}

export function useFinalSettlementLineListQuery(
  orgId: string,
  settlementId: string,
  page = 1,
  pageSize = 100,
) {
  const query = useListFinalSettlementLines(
    orgId,
    settlementId,
    { page, pageSize },
    { query: { placeholderData: keepPreviousData } },
  )
  const responseData = query.data?.data
  const normalizedItems = useMemo(
    () =>
      responseData?.items
        ? (responseData.items as unknown as FinalSettlementLineDto[])
        : NO_LINES,
    [responseData],
  )
  return {
    lines: normalizedItems,
    total: responseData?.total ?? 0,
    isLoading: query.isLoading,
    isError: query.isError,
    error: query.error,
  }
}

export function useFinalSettlementLine(
  orgId: string,
  settlementId: string,
  lineId: string,
) {
  const query = useGetFinalSettlementLine(orgId, settlementId, lineId, {
    query: { enabled: Boolean(orgId) && Boolean(settlementId) && Boolean(lineId) },
  })
  const line = query.data?.data as FinalSettlementLineDto | undefined
  return {
    line: line ?? null,
    isLoading: query.isLoading,
    isError: query.isError,
    error: query.error,
  }
}

/** What the signed-in user may do; used ONLY to show/hide UI. */
export function useOnboardingAbilities(orgId: string): OnboardingAbilities {
  const query = useGetMyPermissions(orgId)
  const snapshot = query.data?.data
  return useMemo(() => {
    if (!snapshot) {
      return {
        canListTemplates: false,
        canCreateTemplate: false,
        canReadTemplate: false,
        canUpdateTemplate: false,
        canDeleteTemplate: false,
        canListInstances: false,
        canCreateInstance: false,
        canReadInstance: false,
        canUpdateInstance: false,
        canDeleteInstance: false,
        canCancelInstance: false,
        canCompleteItem: false,
        canSkipItem: false,
        canReopenItem: false,
        canCreateHandover: false,
        canCompleteHandover: false,
        canListSettlements: false,
        canCreateSettlement: false,
        canReadSettlement: false,
        canUpdateSettlement: false,
        canDeleteSettlement: false,
        canReviewSettlement: false,
        canApproveSettlement: false,
        canPostSettlement: false,
        canReadSensitiveSettlement: false,
        canReadAllSettlements: false,
      }
    }
    const s: PermissionSnapshot = {
      isOwner: snapshot.isOwner,
      statements: snapshot.statements.map(normalizeStatement),
    }
    return deriveOnboardingAbilities(s)
  }, [snapshot])
}

/**
 * Whether the HR module shows in the sidebar (enabled + permitted).
 * The `hr` heading is present only when at least one HR module is enabled
 * AND the user holds at least one HR permission. Cosmetic only — the
 * server enforces everything.
 */
export function useHrVisible(orgId: string): {
  hrVisible: boolean
  isLoading: boolean
} {
  const query = useGetMySidebar(orgId, {
    query: { queryKey: getGetMySidebarQueryKey(orgId) },
  })
  const headings = query.data?.data ?? []
  const hrVisible = headings.some((heading) => heading.name === "hr")
  return { hrVisible, isLoading: query.isLoading }
}

/**
 * Template display names in the UI locale. First page only; a template
 * outside it falls back to the `unknownTemplate` copy.
 */
export function useTemplateNames(orgId: string): {
  getTemplateName: (templateId: string) => string | null
} {
  const { i18n } = useTranslation("onboarding")
  const localeAr = i18n.language.startsWith("ar")
  const query = useListChecklistTemplates(
    orgId,
    { page: 1, pageSize: 100 },
    { query: { placeholderData: keepPreviousData } },
  )
  const byId = useMemo(() => {
    const map = new Map<string, string>()
    for (const item of (query.data?.data.items ?? []) as ChecklistTemplateDto[]) {
      map.set(item.id, localeAr ? item.nameAr : item.nameEn)
    }
    return map
  }, [query.data, localeAr])
  const getTemplateName = useCallback(
    (templateId: string) => byId.get(templateId) ?? null,
    [byId],
  )
  return { getTemplateName }
}

/**
 * Employee display names (list/detail employee columns). First options
 * page only; an employee outside it falls back to the `unknownEmployee`
 * copy. Same pattern as the leave module's `useEmployeeNames`.
 */
export function useEmployeeNames(orgId: string): {
  getEmployeeName: (employeeId: string) => string | null
} {
  const query = useEmployeeOptions(
    orgId,
    { limit: 100 },
    { query: { placeholderData: keepPreviousData } },
  )
  const byId = useMemo(() => {
    const map = new Map<string, string>()
    for (const item of query.data?.data.items ?? []) {
      map.set(item.id, item.name)
    }
    return map
  }, [query.data])
  const getEmployeeName = useCallback(
    (employeeId: string) => byId.get(employeeId) ?? null,
    [byId],
  )
  return { getEmployeeName }
}

const TEMPLATE_OPTIONS_PAGE_SIZE = 20

/**
 * Templates as an async combobox source (instance form template picker).
 * Offset-paginated over `listChecklistTemplates` — there is no server
 * options endpoint. Mirrors the recruitment position-options source:
 * debounced search, nothing fetched until the list is first opened.
 * Names follow the UI locale (`nameAr` for Arabic, `nameEn` otherwise).
 */
export function useTemplateOptions(orgId: string): AsyncOptionsSource {
  const { i18n } = useTranslation("onboarding")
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
      ...getListChecklistTemplatesQueryKey(orgId),
      "template-options",
      { search: committed, locale },
    ],
    queryFn: async ({ pageParam, signal }) => {
      const res = await listChecklistTemplates(
        orgId,
        {
          page: pageParam,
          pageSize: TEMPLATE_OPTIONS_PAGE_SIZE,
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
          name: locale === "ar" ? item.nameAr : item.nameEn,
        })),
      ),
    [query.data, locale],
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

function useInvalidateOnboarding(orgId: string) {
  const queryClient = useQueryClient()
  return useCallback(
    (templateId?: string, instanceId?: string, settlementId?: string) =>
      Promise.all([
        queryClient.invalidateQueries({
          queryKey: getListChecklistTemplatesQueryKey(orgId),
        }),
        queryClient.invalidateQueries({
          queryKey: getListChecklistInstancesQueryKey(orgId),
        }),
        queryClient.invalidateQueries({
          queryKey: getListMyChecklistTasksQueryKey(orgId),
        }),
        queryClient.invalidateQueries({
          queryKey: getListFinalSettlementsQueryKey(orgId),
        }),
        templateId
          ? queryClient.invalidateQueries({
              queryKey: getGetChecklistTemplateQueryKey(orgId, templateId),
            })
          : Promise.resolve(),
        templateId
          ? queryClient.invalidateQueries({
              queryKey: getListChecklistTemplateItemsQueryKey(orgId, templateId),
            })
          : Promise.resolve(),
        instanceId
          ? queryClient.invalidateQueries({
              queryKey: getGetChecklistInstanceQueryKey(orgId, instanceId),
            })
          : Promise.resolve(),
        instanceId
          ? queryClient.invalidateQueries({
              queryKey: getListChecklistInstanceItemsQueryKey(orgId, instanceId),
            })
          : Promise.resolve(),
        instanceId
          ? queryClient.invalidateQueries({
              queryKey: getListAssetHandoversQueryKey(orgId, instanceId),
            })
          : Promise.resolve(),
        settlementId
          ? queryClient.invalidateQueries({
              queryKey: getGetFinalSettlementQueryKey(orgId, settlementId),
            })
          : Promise.resolve(),
        settlementId
          ? queryClient.invalidateQueries({
              queryKey: getListFinalSettlementLinesQueryKey(orgId, settlementId),
            })
          : Promise.resolve(),
      ]),
    [queryClient, orgId],
  )
}

/** `mutateAsync({ orgId, data })` */
export function useCreateChecklistTemplateMutation(orgId: string) {
  const invalidate = useInvalidateOnboarding(orgId)
  return useCreateChecklistTemplate({ mutation: { onSuccess: () => invalidate() } })
}

/** `mutateAsync({ orgId, templateId, data })` */
export function useUpdateChecklistTemplateMutation(orgId: string) {
  const invalidate = useInvalidateOnboarding(orgId)
  return useUpdateChecklistTemplate({
    mutation: {
      onSuccess: (_res, vars) => invalidate(vars.templateId),
    },
  })
}

/** `mutateAsync({ orgId, templateId })` — refused while instances exist (409). */
export function useDeleteChecklistTemplateMutation(orgId: string) {
  const invalidate = useInvalidateOnboarding(orgId)
  return useDeleteChecklistTemplate({ mutation: { onSuccess: () => invalidate() } })
}

/** `mutateAsync({ orgId, templateId, data })` */
export function useCreateChecklistTemplateItemMutation(orgId: string) {
  const invalidate = useInvalidateOnboarding(orgId)
  return useCreateChecklistTemplateItem({
    mutation: {
      onSuccess: (_res, vars) => invalidate(vars.templateId),
    },
  })
}

/** `mutateAsync({ orgId, templateId, itemId, data })` */
export function useUpdateChecklistTemplateItemMutation(orgId: string) {
  const invalidate = useInvalidateOnboarding(orgId)
  return useUpdateChecklistTemplateItem({
    mutation: {
      onSuccess: (_res, vars) => invalidate(vars.templateId),
    },
  })
}

/** `mutateAsync({ orgId, templateId, itemId })` */
export function useDeleteChecklistTemplateItemMutation(orgId: string) {
  const invalidate = useInvalidateOnboarding(orgId)
  return useDeleteChecklistTemplateItem({
    mutation: {
      onSuccess: (_res, vars) => invalidate(vars.templateId),
    },
  })
}

/** `mutateAsync({ orgId, data })` — items are snapshotted from the template. */
export function useCreateChecklistInstanceMutation(orgId: string) {
  const invalidate = useInvalidateOnboarding(orgId)
  return useCreateChecklistInstance({ mutation: { onSuccess: () => invalidate() } })
}

/** `mutateAsync({ orgId, instanceId, data })` — due date / notes only, never status. */
export function useUpdateChecklistInstanceMutation(orgId: string) {
  const invalidate = useInvalidateOnboarding(orgId)
  return useUpdateChecklistInstance({
    mutation: {
      onSuccess: (_res, vars) => invalidate(undefined, vars.instanceId),
    },
  })
}

/** `mutateAsync({ orgId, instanceId })` */
export function useDeleteChecklistInstanceMutation(orgId: string) {
  const invalidate = useInvalidateOnboarding(orgId)
  return useDeleteChecklistInstance({ mutation: { onSuccess: () => invalidate() } })
}

/** `mutateAsync({ orgId, instanceId })` — NOT_STARTED/IN_PROGRESS → CANCELLED. */
export function useCancelChecklistInstanceMutation(orgId: string) {
  const invalidate = useInvalidateOnboarding(orgId)
  return useCancelChecklistInstance({
    mutation: {
      onSuccess: (_res, vars) => invalidate(undefined, vars.instanceId),
    },
  })
}

/** `mutateAsync({ orgId, instanceId, itemId, data })` — PENDING items only; completing the last open item completes the instance. */
export function useCompleteChecklistInstanceItemMutation(orgId: string) {
  const invalidate = useInvalidateOnboarding(orgId)
  return useCompleteChecklistInstanceItem({
    mutation: {
      onSuccess: (_res, vars) => invalidate(undefined, vars.instanceId),
    },
  })
}

/** `mutateAsync({ orgId, instanceId, itemId, data })` — PENDING items only; required items cannot be skipped. */
export function useSkipChecklistInstanceItemMutation(orgId: string) {
  const invalidate = useInvalidateOnboarding(orgId)
  return useSkipChecklistInstanceItem({
    mutation: {
      onSuccess: (_res, vars) => invalidate(undefined, vars.instanceId),
    },
  })
}

/** `mutateAsync({ orgId, instanceId, itemId })` — COMPLETED/SKIPPED → PENDING. */
export function useReopenChecklistInstanceItemMutation(orgId: string) {
  const invalidate = useInvalidateOnboarding(orgId)
  return useReopenChecklistInstanceItem({
    mutation: {
      onSuccess: (_res, vars) => invalidate(undefined, vars.instanceId),
    },
  })
}

/** `mutateAsync({ orgId, instanceId, data })` — assetId is a soft reference until the extras module lands (D-ONB-12). */
export function useCreateAssetHandoverMutation(orgId: string) {
  const invalidate = useInvalidateOnboarding(orgId)
  return useCreateAssetHandover({
    mutation: {
      onSuccess: (_res, vars) => invalidate(undefined, vars.instanceId),
    },
  })
}

/** `mutateAsync({ orgId, instanceId, handoverId, data })` — PENDING → HANDED_OVER. */
export function useCompleteAssetHandoverMutation(orgId: string) {
  const invalidate = useInvalidateOnboarding(orgId)
  return useCompleteAssetHandover({
    mutation: {
      onSuccess: (_res, vars) => invalidate(undefined, vars.instanceId),
    },
  })
}

/** `mutateAsync({ orgId, data })` — one DRAFT/REVIEWED/APPROVED settlement per employee at a time. */
export function useCreateFinalSettlementMutation(orgId: string) {
  const invalidate = useInvalidateOnboarding(orgId)
  return useCreateFinalSettlement({ mutation: { onSuccess: () => invalidate() } })
}

/** `mutateAsync({ orgId, settlementId })` — DRAFT only. */
export function useDeleteFinalSettlementMutation(orgId: string) {
  const invalidate = useInvalidateOnboarding(orgId)
  return useDeleteFinalSettlement({ mutation: { onSuccess: () => invalidate() } })
}

/** `mutateAsync({ orgId, settlementId })` — DRAFT → REVIEWED; requires the employee TERMINATED. */
export function useReviewFinalSettlementMutation(orgId: string) {
  const invalidate = useInvalidateOnboarding(orgId)
  return useReviewFinalSettlement({
    mutation: {
      onSuccess: (_res, vars) => invalidate(undefined, undefined, vars.settlementId),
    },
  })
}

/** `mutateAsync({ orgId, settlementId, data })` — REVIEWED → APPROVED; approver ≠ creator (H12); approval note required when unrecoveredMinor > 0. */
export function useApproveFinalSettlementMutation(orgId: string) {
  const invalidate = useInvalidateOnboarding(orgId)
  return useApproveFinalSettlement({
    mutation: {
      onSuccess: (_res, vars) => invalidate(undefined, undefined, vars.settlementId),
    },
  })
}

/** `mutateAsync({ orgId, settlementId })` — APPROVED → POSTED; always refuses HR_FINAL_SETTLEMENT_POSTING_UNAVAILABLE (409) until the accounting owner lands SALARIES_PAYABLE + the final_settlement event (D-ONB-2). */
export function usePostFinalSettlementMutation(orgId: string) {
  const invalidate = useInvalidateOnboarding(orgId)
  return usePostFinalSettlement({
    mutation: {
      onSuccess: (_res, vars) => invalidate(undefined, undefined, vars.settlementId),
    },
  })
}

/** `mutateAsync({ orgId, settlementId, data })` — lines are proposals; only while the settlement is DRAFT. */
export function useCreateFinalSettlementLineMutation(orgId: string) {
  const invalidate = useInvalidateOnboarding(orgId)
  return useCreateFinalSettlementLine({
    mutation: {
      onSuccess: (_res, vars) => invalidate(undefined, undefined, vars.settlementId),
    },
  })
}

/** `mutateAsync({ orgId, settlementId, lineId, data })` */
export function useUpdateFinalSettlementLineMutation(orgId: string) {
  const invalidate = useInvalidateOnboarding(orgId)
  return useUpdateFinalSettlementLine({
    mutation: {
      onSuccess: (_res, vars) => invalidate(undefined, undefined, vars.settlementId),
    },
  })
}

/** `mutateAsync({ orgId, settlementId, lineId })` */
export function useDeleteFinalSettlementLineMutation(orgId: string) {
  const invalidate = useInvalidateOnboarding(orgId)
  return useDeleteFinalSettlementLine({
    mutation: {
      onSuccess: (_res, vars) => invalidate(undefined, undefined, vars.settlementId),
    },
  })
}

export type {
  AssetHandoverStatus,
  ChecklistInstanceItemStatus,
  ChecklistInstanceStatus,
  ChecklistTemplateType,
  FinalSettlementLineKind,
  FinalSettlementLineSourceType,
  FinalSettlementStatus,
}
