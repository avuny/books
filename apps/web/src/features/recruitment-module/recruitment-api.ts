/**
 * The only file in this module that knows the shape of the generated API
 * client (@/api). Everything else consumes the normalized values returned here.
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
  getGetApplicantQueryKey,
  getGetApplicationQueryKey,
  getGetInterviewQueryKey,
  getGetJobOpeningQueryKey,
  getGetMySidebarQueryKey,
  getGetOfferQueryKey,
  getListApplicantsQueryKey,
  getListApplicationsQueryKey,
  getListInterviewFeedbackQueryKey,
  getListJobOpeningsQueryKey,
  getListOpeningApplicationsQueryKey,
  getListPositionsQueryKey,
  listPositions,
  useApproveOffer,
  useCloseJobOpening,
  useCreateApplicant,
  useCreateApplication,
  useCreateInterview,
  useCreateJobOpening,
  useCreateOffer,
  useDeleteApplicant,
  useDeleteApplication,
  useDeleteInterview,
  useDeleteJobOpening,
  useDeleteOffer,
  useFillJobOpening,
  useGetApplicant,
  useGetApplication,
  useGetInterview,
  useGetJobOpening,
  useGetMyPermissions,
  useGetMySidebar,
  useGetOffer,
  useHireApplication,
  useHoldJobOpening,
  useListApplicants,
  useListApplications,
  useListInterviewFeedback,
  useListInterviews,
  useListJobOpenings,
  useListOffers,
  useListOpeningApplications,
  useListPositions,
  useMoveApplication,
  useOpenJobOpening,
  useRecordOfferOutcome,
  useSubmitInterviewFeedback,
  useUpdateApplicant,
  useUpdateInterview,
  useUpdateJobOpening,
  useUpdateOffer,
  useWithdrawApplicantConsent,
} from "@/api"
import type { PositionDto } from "@/api/model/orgStructure"

import { deriveRecruitmentAbilities } from "./lib/recruitment-permissions.js"
import type {
  ApplicantDto,
  ApplicantListItemDto,
  ApplicantScope,
  ApplicantStatus,
  ApplicationDto,
  ApplicationListItemDto,
  ApplicationScope,
  ApplicationStage,
  InterviewDto,
  InterviewFeedbackDto,
  InterviewListItemDto,
  JobOpeningDto,
  JobOpeningListItemDto,
  JobOpeningScope,
  JobOpeningStatus,
  OfferDto,
  OfferListItemDto,
  OfferStatus,
  RecruitmentAbilities,
} from "./types.js"

const NO_OPENINGS: JobOpeningListItemDto[] = []
const NO_APPLICANTS: ApplicantListItemDto[] = []
const NO_APPLICATIONS: ApplicationListItemDto[] = []
const NO_INTERVIEWS: InterviewListItemDto[] = []
const NO_OFFERS: OfferListItemDto[] = []
const NO_FEEDBACK: InterviewFeedbackDto[] = []

export function normalizeStatement(s: {
  effect?: string
  resource: string
  action: string
  resourceId?: string
}): PermissionSnapshot["statements"][number] {
  return {
    effect: s.effect === "deny" ? ("deny" as const) : ("allow" as const),
    resource:
      s.resource as PermissionSnapshot["statements"][number]["resource"],
    action: s.action as PermissionSnapshot["statements"][number]["action"],
    resourceId: s.resourceId ?? "*",
  }
}

/* -------------------------------- queries -------------------------------- */

export interface JobOpeningListParams {
  page: number // 1-based
  pageSize: number
  scope: JobOpeningScope
  search: string
  positionId?: string
}

export function useJobOpeningListQuery(
  orgId: string,
  { page, pageSize, scope, search, positionId }: JobOpeningListParams
) {
  const trimmed = search.trim()
  const query = useListJobOpenings(
    orgId,
    {
      page,
      pageSize,
      status: scope === "all" ? undefined : scope,
      positionId: positionId || undefined,
      search: trimmed ? trimmed : undefined,
    },
    { query: { placeholderData: keepPreviousData } }
  )

  const responseData = query.data?.data
  const normalizedItems = useMemo(
    () =>
      responseData?.items
        ? (responseData.items as unknown as JobOpeningListItemDto[])
        : NO_OPENINGS,
    [responseData]
  )

  return {
    openings: normalizedItems,
    total: responseData?.total ?? 0,
    isLoading: query.isLoading,
    isError: query.isError,
    error: query.error,
    refetch: query.refetch,
  }
}

export function useJobOpening(orgId: string, jobOpeningId: string) {
  const query = useGetJobOpening(orgId, jobOpeningId, {
    query: { enabled: Boolean(orgId) && Boolean(jobOpeningId) },
  })
  const opening = query.data?.data as JobOpeningDto | undefined
  return {
    opening: opening ?? null,
    isLoading: query.isLoading,
    isError: query.isError,
    error: query.error,
  }
}

export interface ApplicantListParams {
  page: number // 1-based
  pageSize: number
  scope: ApplicantScope
  search: string
}

export function useApplicantListQuery(
  orgId: string,
  { page, pageSize, scope, search }: ApplicantListParams
) {
  const trimmed = search.trim()
  const query = useListApplicants(
    orgId,
    {
      page,
      pageSize,
      status: scope === "all" ? undefined : scope,
      search: trimmed ? trimmed : undefined,
    },
    { query: { placeholderData: keepPreviousData } }
  )

  const responseData = query.data?.data
  const normalizedItems = useMemo(
    () =>
      responseData?.items
        ? (responseData.items as unknown as ApplicantListItemDto[])
        : NO_APPLICANTS,
    [responseData]
  )

  return {
    applicants: normalizedItems,
    total: responseData?.total ?? 0,
    isLoading: query.isLoading,
    isError: query.isError,
    error: query.error,
    refetch: query.refetch,
  }
}

export function useApplicant(orgId: string, applicantId: string) {
  const query = useGetApplicant(orgId, applicantId, {
    query: { enabled: Boolean(orgId) && Boolean(applicantId) },
  })
  const applicant = query.data?.data as ApplicantDto | undefined
  return {
    applicant: applicant ?? null,
    isLoading: query.isLoading,
    isError: query.isError,
    error: query.error,
  }
}

export interface ApplicationListParams {
  page: number // 1-based
  pageSize: number
  scope: ApplicationScope
  openingId?: string
  applicantId?: string
}

export function useApplicationListQuery(
  orgId: string,
  { page, pageSize, scope, openingId, applicantId }: ApplicationListParams
) {
  const query = useListApplications(
    orgId,
    {
      page,
      pageSize,
      stage: scope === "all" ? undefined : scope,
      openingId: openingId || undefined,
      applicantId: applicantId || undefined,
    },
    { query: { placeholderData: keepPreviousData } }
  )

  const responseData = query.data?.data
  const normalizedItems = useMemo(
    () =>
      responseData?.items
        ? (responseData.items as unknown as ApplicationListItemDto[])
        : NO_APPLICATIONS,
    [responseData]
  )

  return {
    applications: normalizedItems,
    total: responseData?.total ?? 0,
    isLoading: query.isLoading,
    isError: query.isError,
    error: query.error,
  }
}

export function useOpeningApplications(
  orgId: string,
  jobOpeningId: string,
  page = 1,
  pageSize = 100
) {
  const query = useListOpeningApplications(
    orgId,
    jobOpeningId,
    { page, pageSize },
    { query: { placeholderData: keepPreviousData } }
  )
  const responseData = query.data?.data
  const normalizedItems = useMemo(
    () =>
      responseData?.items
        ? (responseData.items as unknown as ApplicationListItemDto[])
        : NO_APPLICATIONS,
    [responseData]
  )
  return {
    applications: normalizedItems,
    total: responseData?.total ?? 0,
    isLoading: query.isLoading,
    isError: query.isError,
    error: query.error,
  }
}

export function useApplication(orgId: string, applicationId: string) {
  const query = useGetApplication(orgId, applicationId, {
    query: { enabled: Boolean(orgId) && Boolean(applicationId) },
  })
  const application = query.data?.data as ApplicationDto | undefined
  return {
    application: application ?? null,
    isLoading: query.isLoading,
    isError: query.isError,
    error: query.error,
  }
}

export function useInterviewListQuery(
  orgId: string,
  applicationId: string,
  page = 1,
  pageSize = 100
) {
  const query = useListInterviews(
    orgId,
    applicationId,
    { page, pageSize },
    { query: { placeholderData: keepPreviousData } }
  )
  const responseData = query.data?.data
  const normalizedItems = useMemo(
    () =>
      responseData?.items
        ? (responseData.items as unknown as InterviewListItemDto[])
        : NO_INTERVIEWS,
    [responseData]
  )
  return {
    interviews: normalizedItems,
    total: responseData?.total ?? 0,
    isLoading: query.isLoading,
    isError: query.isError,
    error: query.error,
  }
}

export function useInterview(orgId: string, interviewId: string) {
  const query = useGetInterview(orgId, interviewId, {
    query: { enabled: Boolean(orgId) && Boolean(interviewId) },
  })
  const interview = query.data?.data as InterviewDto | undefined
  return {
    interview: interview ?? null,
    isLoading: query.isLoading,
    isError: query.isError,
    error: query.error,
  }
}

export function useInterviewFeedbackListQuery(
  orgId: string,
  interviewId: string
) {
  const query = useListInterviewFeedback(orgId, interviewId, {
    query: { placeholderData: keepPreviousData },
  })
  const items = useMemo(
    () =>
      query.data?.data.items
        ? (query.data.data.items as unknown as InterviewFeedbackDto[])
        : NO_FEEDBACK,
    [query.data]
  )
  return {
    feedback: items,
    isLoading: query.isLoading,
    isError: query.isError,
    error: query.error,
  }
}

export function useOfferListQuery(
  orgId: string,
  applicationId: string,
  page = 1,
  pageSize = 100
) {
  const query = useListOffers(
    orgId,
    applicationId,
    { page, pageSize },
    { query: { placeholderData: keepPreviousData } }
  )
  const responseData = query.data?.data
  const normalizedItems = useMemo(
    () =>
      responseData?.items
        ? (responseData.items as unknown as OfferListItemDto[])
        : NO_OFFERS,
    [responseData]
  )
  return {
    offers: normalizedItems,
    total: responseData?.total ?? 0,
    isLoading: query.isLoading,
    isError: query.isError,
    error: query.error,
  }
}

export function useOffer(orgId: string, offerId: string) {
  const query = useGetOffer(orgId, offerId, {
    query: { enabled: Boolean(orgId) && Boolean(offerId) },
  })
  const offer = query.data?.data as OfferDto | undefined
  return {
    offer: offer ?? null,
    isLoading: query.isLoading,
    isError: query.isError,
    error: query.error,
  }
}

/** What the signed-in user may do; used ONLY to show/hide UI. */
export function useRecruitmentAbilities(orgId: string): RecruitmentAbilities {
  const query = useGetMyPermissions(orgId)
  const snapshot = query.data?.data
  return useMemo(() => {
    if (!snapshot) {
      return {
        canListOpenings: false,
        canCreateOpening: false,
        canReadOpening: false,
        canUpdateOpening: false,
        canDeleteOpening: false,
        canReadAllOpenings: false,
        canListApplicants: false,
        canCreateApplicant: false,
        canReadApplicant: false,
        canUpdateApplicant: false,
        canDeleteApplicant: false,
        canExportApplicants: false,
        canReadAllApplicants: false,
        canListApplications: false,
        canCreateApplication: false,
        canReadApplication: false,
        canUpdateApplication: false,
        canDeleteApplication: false,
        canHireApplication: false,
        canReadAllApplications: false,
        canListInterviews: false,
        canCreateInterview: false,
        canReadInterview: false,
        canUpdateInterview: false,
        canDeleteInterview: false,
        canReadAllInterviews: false,
        canCreateFeedback: false,
        canListFeedback: false,
        canListOffers: false,
        canCreateOffer: false,
        canReadOffer: false,
        canUpdateOffer: false,
        canDeleteOffer: false,
        canApproveOffer: false,
        canReadSensitiveOffer: false,
        canReadAllOffers: false,
      }
    }
    const s: PermissionSnapshot = {
      isOwner: snapshot.isOwner,
      statements: snapshot.statements.map(normalizeStatement),
    }
    return deriveRecruitmentAbilities(s)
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
 * Position display names in the UI locale. First page only; a position
 * outside it falls back to the `unknownPosition` copy.
 */
export function usePositionNames(orgId: string): {
  getPositionName: (positionId: string) => string | null
} {
  const { i18n } = useTranslation("recruitment")
  const localeAr = i18n.language.startsWith("ar")
  const query = useListPositions(
    orgId,
    { page: 1, pageSize: 100 },
    { query: { placeholderData: keepPreviousData } }
  )
  const byId = useMemo(() => {
    const map = new Map<string, string>()
    for (const item of (query.data?.data.items ?? []) as PositionDto[]) {
      map.set(item.id, localeAr ? item.titleAr : item.titleEn)
    }
    return map
  }, [query.data, localeAr])
  const getPositionName = useCallback(
    (positionId: string) => byId.get(positionId) ?? null,
    [byId]
  )
  return { getPositionName }
}

const POSITION_OPTIONS_PAGE_SIZE = 20

/**
 * Positions as an async combobox source (opening form position picker).
 * Offset-paginated over `listPositions` — there is no server options
 * endpoint. Mirrors the leave type-options source: debounced search,
 * nothing fetched until the list is first opened. Names follow the UI
 * locale (`titleAr` for Arabic, `titleEn` otherwise).
 */
export function usePositionOptions(orgId: string): AsyncOptionsSource {
  const { i18n } = useTranslation("recruitment")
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
    [onSearchChange]
  )

  const query = useInfiniteQuery({
    queryKey: [
      ...getListPositionsQueryKey(orgId),
      "position-options",
      { search: committed, locale },
    ],
    queryFn: async ({ pageParam, signal }) => {
      const res = await listPositions(
        orgId,
        {
          page: pageParam,
          pageSize: POSITION_OPTIONS_PAGE_SIZE,
          search: committed || undefined,
        },
        { signal }
      )
      return res.data
    },
    initialPageParam: 1,
    getNextPageParam: (lastPage, allPages) => {
      const total = lastPage?.total ?? 0
      const loaded = allPages.reduce(
        (count, page) => count + (page?.items.length ?? 0),
        0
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
          name: locale === "ar" ? item.titleAr : item.titleEn,
        }))
      ),
    [query.data, locale]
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

function useInvalidateRecruitment(orgId: string) {
  const queryClient = useQueryClient()
  return useCallback(
    (
      jobOpeningId?: string,
      applicantId?: string,
      applicationId?: string,
      interviewId?: string,
      offerId?: string
    ) =>
      Promise.all([
        queryClient.invalidateQueries({
          queryKey: getListJobOpeningsQueryKey(orgId),
        }),
        queryClient.invalidateQueries({
          queryKey: getListApplicantsQueryKey(orgId),
        }),
        queryClient.invalidateQueries({
          queryKey: getListApplicationsQueryKey(orgId),
        }),
        jobOpeningId
          ? queryClient.invalidateQueries({
              queryKey: getGetJobOpeningQueryKey(orgId, jobOpeningId),
            })
          : Promise.resolve(),
        jobOpeningId
          ? queryClient.invalidateQueries({
              queryKey: getListOpeningApplicationsQueryKey(orgId, jobOpeningId),
            })
          : Promise.resolve(),
        applicantId
          ? queryClient.invalidateQueries({
              queryKey: getGetApplicantQueryKey(orgId, applicantId),
            })
          : Promise.resolve(),
        applicationId
          ? queryClient.invalidateQueries({
              queryKey: getGetApplicationQueryKey(orgId, applicationId),
            })
          : Promise.resolve(),
        interviewId
          ? queryClient.invalidateQueries({
              queryKey: getGetInterviewQueryKey(orgId, interviewId),
            })
          : Promise.resolve(),
        interviewId
          ? queryClient.invalidateQueries({
              queryKey: getListInterviewFeedbackQueryKey(orgId, interviewId),
            })
          : Promise.resolve(),
        offerId
          ? queryClient.invalidateQueries({
              queryKey: getGetOfferQueryKey(orgId, offerId),
            })
          : Promise.resolve(),
      ]),
    [queryClient, orgId]
  )
}

/** `mutateAsync({ orgId, data })` */
export function useCreateJobOpeningMutation(orgId: string) {
  const invalidate = useInvalidateRecruitment(orgId)
  return useCreateJobOpening({ mutation: { onSuccess: () => invalidate() } })
}

/** `mutateAsync({ orgId, openingId, data })` */
export function useUpdateJobOpeningMutation(orgId: string) {
  const invalidate = useInvalidateRecruitment(orgId)
  return useUpdateJobOpening({
    mutation: {
      onSuccess: (_res, vars) => invalidate(vars.openingId),
    },
  })
}

/** `mutateAsync({ orgId, openingId })` */
export function useDeleteJobOpeningMutation(orgId: string) {
  const invalidate = useInvalidateRecruitment(orgId)
  return useDeleteJobOpening({ mutation: { onSuccess: () => invalidate() } })
}

/** `mutateAsync({ orgId, openingId })` — lifecycle: open / hold / fill / close. */
export function useOpenJobOpeningMutation(orgId: string) {
  const invalidate = useInvalidateRecruitment(orgId)
  return useOpenJobOpening({
    mutation: {
      onSuccess: (_res, vars) => invalidate(vars.openingId),
    },
  })
}

export function useHoldJobOpeningMutation(orgId: string) {
  const invalidate = useInvalidateRecruitment(orgId)
  return useHoldJobOpening({
    mutation: {
      onSuccess: (_res, vars) => invalidate(vars.openingId),
    },
  })
}

export function useFillJobOpeningMutation(orgId: string) {
  const invalidate = useInvalidateRecruitment(orgId)
  return useFillJobOpening({
    mutation: {
      onSuccess: (_res, vars) => invalidate(vars.openingId),
    },
  })
}

export function useCloseJobOpeningMutation(orgId: string) {
  const invalidate = useInvalidateRecruitment(orgId)
  return useCloseJobOpening({
    mutation: {
      onSuccess: (_res, vars) => invalidate(vars.openingId),
    },
  })
}

/** `mutateAsync({ orgId, data })` */
export function useCreateApplicantMutation(orgId: string) {
  const invalidate = useInvalidateRecruitment(orgId)
  return useCreateApplicant({ mutation: { onSuccess: () => invalidate() } })
}

/** `mutateAsync({ orgId, applicantId, data })` */
export function useUpdateApplicantMutation(orgId: string) {
  const invalidate = useInvalidateRecruitment(orgId)
  return useUpdateApplicant({
    mutation: {
      onSuccess: (_res, vars) => invalidate(undefined, vars.applicantId),
    },
  })
}

/** `mutateAsync({ orgId, applicantId })` */
export function useDeleteApplicantMutation(orgId: string) {
  const invalidate = useInvalidateRecruitment(orgId)
  return useDeleteApplicant({ mutation: { onSuccess: () => invalidate() } })
}

/** `mutateAsync({ orgId, applicantId })` — consent withdrawal (D-REC-12). */
export function useWithdrawApplicantConsentMutation(orgId: string) {
  const invalidate = useInvalidateRecruitment(orgId)
  return useWithdrawApplicantConsent({
    mutation: {
      onSuccess: (_res, vars) => invalidate(undefined, vars.applicantId),
    },
  })
}

/** `mutateAsync({ orgId, data })` — consent is captured here (D-REC-12). */
export function useCreateApplicationMutation(orgId: string) {
  const invalidate = useInvalidateRecruitment(orgId)
  return useCreateApplication({ mutation: { onSuccess: () => invalidate() } })
}

/** `mutateAsync({ orgId, applicationId, data })` */
export function useMoveApplicationMutation(orgId: string) {
  const invalidate = useInvalidateRecruitment(orgId)
  return useMoveApplication({
    mutation: {
      onSuccess: (_res, vars) =>
        invalidate(undefined, undefined, vars.applicationId),
    },
  })
}

/** `mutateAsync({ orgId, applicationId, data })` — creates the DRAFT employee exactly once (D-REC-8). */
export function useHireApplicationMutation(orgId: string) {
  const invalidate = useInvalidateRecruitment(orgId)
  return useHireApplication({
    mutation: {
      onSuccess: (_res, vars) =>
        invalidate(undefined, undefined, vars.applicationId),
    },
  })
}

/** `mutateAsync({ orgId, applicationId })` */
export function useDeleteApplicationMutation(orgId: string) {
  const invalidate = useInvalidateRecruitment(orgId)
  return useDeleteApplication({ mutation: { onSuccess: () => invalidate() } })
}

/** `mutateAsync({ orgId, applicationId, data })` */
export function useCreateInterviewMutation(orgId: string) {
  const invalidate = useInvalidateRecruitment(orgId)
  return useCreateInterview({ mutation: { onSuccess: () => invalidate() } })
}

/** `mutateAsync({ orgId, interviewId, data })` */
export function useUpdateInterviewMutation(orgId: string) {
  const invalidate = useInvalidateRecruitment(orgId)
  return useUpdateInterview({
    mutation: {
      onSuccess: (_res, vars) =>
        invalidate(undefined, undefined, undefined, vars.interviewId),
    },
  })
}

/** `mutateAsync({ orgId, interviewId })` */
export function useDeleteInterviewMutation(orgId: string) {
  const invalidate = useInvalidateRecruitment(orgId)
  return useDeleteInterview({ mutation: { onSuccess: () => invalidate() } })
}

/** `mutateAsync({ orgId, interviewId, data })` — append-only feedback (D-REC-22). */
export function useSubmitInterviewFeedbackMutation(orgId: string) {
  const invalidate = useInvalidateRecruitment(orgId)
  return useSubmitInterviewFeedback({
    mutation: {
      onSuccess: (_res, vars) =>
        invalidate(undefined, undefined, undefined, vars.interviewId),
    },
  })
}

/** `mutateAsync({ orgId, applicationId, data })` */
export function useCreateOfferMutation(orgId: string) {
  const invalidate = useInvalidateRecruitment(orgId)
  return useCreateOffer({ mutation: { onSuccess: () => invalidate() } })
}

/** `mutateAsync({ orgId, offerId, data })` — terms editable only while DRAFT (D-REC-24). */
export function useUpdateOfferMutation(orgId: string) {
  const invalidate = useInvalidateRecruitment(orgId)
  return useUpdateOffer({
    mutation: {
      onSuccess: (_res, vars) =>
        invalidate(undefined, undefined, undefined, undefined, vars.offerId),
    },
  })
}

/** `mutateAsync({ orgId, offerId })` */
export function useDeleteOfferMutation(orgId: string) {
  const invalidate = useInvalidateRecruitment(orgId)
  return useDeleteOffer({ mutation: { onSuccess: () => invalidate() } })
}

/** `mutateAsync({ orgId, offerId })` — DRAFT → SENT, self-approval refused (H12, D-REC-4). */
export function useApproveOfferMutation(orgId: string) {
  const invalidate = useInvalidateRecruitment(orgId)
  return useApproveOffer({
    mutation: {
      onSuccess: (_res, vars) =>
        invalidate(undefined, undefined, undefined, undefined, vars.offerId),
    },
  })
}

/** `mutateAsync({ orgId, offerId, data })` — SENT → ACCEPTED | DECLINED | EXPIRED. */
export function useRecordOfferOutcomeMutation(orgId: string) {
  const invalidate = useInvalidateRecruitment(orgId)
  return useRecordOfferOutcome({
    mutation: {
      onSuccess: (_res, vars) =>
        invalidate(undefined, undefined, undefined, undefined, vars.offerId),
    },
  })
}

export type { ApplicantStatus, ApplicationStage, JobOpeningStatus, OfferStatus }
