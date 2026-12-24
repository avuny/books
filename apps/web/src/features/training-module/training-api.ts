/**
 * The only file in this module that knows the shape of the generated API
 * client (@/api). Everything else consumes the normalized values returned here.
 *
 * OperationIds, DTOs and field names match
 * `packages/contracts/src/training` (R1, branch bot-007/hr-training,
 * head fe0db234) and the fixed 25-endpoint inventory exactly — see
 * `apps/web/src/api/model/training.ts`. The server carries display
 * names on the session, enrollment, certification, gap and reminder
 * DTOs, so no client-side name resolution is needed. Status moves
 * through PATCH; the only lifecycle POST is the manual reminder run
 * (D-TRN-11). Employee options reuse the employee-module options
 * endpoint shape (cursor-paginated, debounced, nothing fetched until
 * opened) through the generated client, so this feature never
 * imports another feature.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { useTranslation } from "react-i18next"
import {
  keepPreviousData,
  useInfiniteQuery,
  useQueryClient,
} from "@tanstack/react-query"
import type { PermissionSnapshot } from "@avuny/contracts"
import type {
  AsyncOptionsSource,
  ComboboxOption,
} from "@workspace/ui/blocks/form"

import {
  employeeOptions,
  getEmployeeOptionsQueryKey,
  getGetHrCertificationQueryKey,
  getGetTrainingCourseQueryKey,
  getGetTrainingEnrollmentQueryKey,
  getGetTrainingSessionQueryKey,
  getListCertificationRemindersQueryKey,
  getListExpiringCertificationsQueryKey,
  getListHrCertificationsQueryKey,
  getListMandatoryTrainingGapsQueryKey,
  getListMyCertificatesQueryKey,
  getListTrainingCoursesQueryKey,
  getListTrainingEnrollmentsQueryKey,
  getListTrainingSessionsQueryKey,
  listTrainingCourses,
  listTrainingSessions,
  useCreateTrainingEnrollment,
  useCreateHrCertification,
  useCreateTrainingCourse,
  useCreateTrainingSession,
  useDeleteTrainingEnrollment,
  useDeleteHrCertification,
  useDeleteTrainingCourse,
  useDeleteTrainingSession,
  useGetHrCertification,
  useGetMyPermissions,
  useGetTrainingCourse,
  useGetTrainingEnrollment,
  useGetTrainingSession,
  useListCertificationReminders,
  useListExpiringCertifications,
  useListHrCertifications,
  useListMandatoryTrainingGaps,
  useListMyCertificates,
  useListTrainingCourses,
  useListTrainingEnrollments,
  useListTrainingSessions,
  useRunCertificationReminders,
  useUpdateTrainingEnrollment,
  useUpdateHrCertification,
  useUpdateTrainingCourse,
  useUpdateTrainingSession,
} from "@/api"

import { deriveTrainingAbilities } from "./lib/training-permissions.js"
import type {
  CertificationDto,
  CertificationListItemDto,
  CertificationReminderDto,
  CertificationReminderScope,
  CertificationScope,
  CourseDto,
  CourseScope,
  EnrollmentDto,
  EnrollmentScope,
  MandatoryTrainingGapDto,
  TrainingAbilities,
  TrainingSessionDto,
  TrainingSessionScope,
} from "./types.js"

const NO_COURSES: CourseDto[] = []
const NO_SESSIONS: TrainingSessionDto[] = []
const NO_ENROLLMENTS: EnrollmentDto[] = []
const NO_CERTIFICATIONS: CertificationListItemDto[] = []
const NO_GAPS: MandatoryTrainingGapDto[] = []
const NO_REMINDERS: CertificationReminderDto[] = []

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

export interface CourseListParams {
  page: number // 1-based
  pageSize: number
  scope: CourseScope
  search: string
}

export function useCourseListQuery(
  orgId: string,
  { page, pageSize, scope, search }: CourseListParams
) {
  const trimmed = search.trim()
  const query = useListTrainingCourses(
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
        ? (responseData.items as unknown as CourseDto[])
        : NO_COURSES,
    [responseData]
  )
  return {
    courses: normalizedItems,
    total: responseData?.total ?? 0,
    isLoading: query.isLoading,
    isError: query.isError,
    error: query.error,
    refetch: query.refetch,
  }
}

export function useCourse(orgId: string, courseId: string) {
  const query = useGetTrainingCourse(orgId, courseId, {
    query: { enabled: Boolean(orgId) && Boolean(courseId) },
  })
  const course = query.data?.data as CourseDto | undefined
  return {
    course: course ?? null,
    isLoading: query.isLoading,
    isError: query.isError,
    error: query.error,
  }
}

export interface TrainingSessionListParams {
  page: number // 1-based
  pageSize: number
  scope: TrainingSessionScope
  search: string
  courseId?: string
}

export function useTrainingSessionListQuery(
  orgId: string,
  { page, pageSize, scope, search, courseId }: TrainingSessionListParams
) {
  const trimmed = search.trim()
  const query = useListTrainingSessions(
    orgId,
    {
      page,
      pageSize,
      status: scope === "all" ? undefined : scope,
      search: trimmed ? trimmed : undefined,
      courseId: courseId || undefined,
    },
    { query: { placeholderData: keepPreviousData } }
  )
  const responseData = query.data?.data
  const normalizedItems = useMemo(
    () =>
      responseData?.items
        ? (responseData.items as unknown as TrainingSessionDto[])
        : NO_SESSIONS,
    [responseData]
  )
  return {
    sessions: normalizedItems,
    total: responseData?.total ?? 0,
    isLoading: query.isLoading,
    isError: query.isError,
    error: query.error,
    refetch: query.refetch,
  }
}

export function useTrainingSession(orgId: string, sessionId: string) {
  const query = useGetTrainingSession(orgId, sessionId, {
    query: { enabled: Boolean(orgId) && Boolean(sessionId) },
  })
  const session = query.data?.data as TrainingSessionDto | undefined
  return {
    session: session ?? null,
    isLoading: query.isLoading,
    isError: query.isError,
    error: query.error,
  }
}

export interface EnrollmentListParams {
  page: number // 1-based
  pageSize: number
  scope: EnrollmentScope
  sessionId?: string
  employeeId?: string
}

export function useEnrollmentListQuery(
  orgId: string,
  { page, pageSize, scope, sessionId, employeeId }: EnrollmentListParams
) {
  const query = useListTrainingEnrollments(
    orgId,
    {
      page,
      pageSize,
      status: scope === "all" ? undefined : scope,
      sessionId: sessionId || undefined,
      employeeId: employeeId || undefined,
    },
    { query: { placeholderData: keepPreviousData } }
  )
  const responseData = query.data?.data
  const normalizedItems = useMemo(
    () =>
      responseData?.items
        ? (responseData.items as unknown as EnrollmentDto[])
        : NO_ENROLLMENTS,
    [responseData]
  )
  return {
    enrollments: normalizedItems,
    total: responseData?.total ?? 0,
    isLoading: query.isLoading,
    isError: query.isError,
    error: query.error,
    refetch: query.refetch,
  }
}

export function useEnrollment(orgId: string, enrollmentId: string) {
  const query = useGetTrainingEnrollment(orgId, enrollmentId, {
    query: { enabled: Boolean(orgId) && Boolean(enrollmentId) },
  })
  const enrollment = query.data?.data as EnrollmentDto | undefined
  return {
    enrollment: enrollment ?? null,
    isLoading: query.isLoading,
    isError: query.isError,
    error: query.error,
  }
}

export interface CertificationListParams {
  page: number // 1-based
  pageSize: number
  scope: CertificationScope
  search: string
  employeeId?: string
  courseId?: string
}

export function useCertificationListQuery(
  orgId: string,
  {
    page,
    pageSize,
    scope,
    search,
    employeeId,
    courseId,
  }: CertificationListParams
) {
  const trimmed = search.trim()
  const query = useListHrCertifications(
    orgId,
    {
      page,
      pageSize,
      validity: scope === "all" ? undefined : scope,
      search: trimmed ? trimmed : undefined,
      employeeId: employeeId || undefined,
      courseId: courseId || undefined,
    },
    { query: { placeholderData: keepPreviousData } }
  )
  const responseData = query.data?.data
  const normalizedItems = useMemo(
    () =>
      responseData?.items
        ? (responseData.items as unknown as CertificationListItemDto[])
        : NO_CERTIFICATIONS,
    [responseData]
  )
  return {
    certifications: normalizedItems,
    total: responseData?.total ?? 0,
    isLoading: query.isLoading,
    isError: query.isError,
    error: query.error,
    refetch: query.refetch,
  }
}

export function useCertification(orgId: string, certificationId: string) {
  const query = useGetHrCertification(orgId, certificationId, {
    query: { enabled: Boolean(orgId) && Boolean(certificationId) },
  })
  const certification = query.data?.data as CertificationDto | undefined
  return {
    certification: certification ?? null,
    isLoading: query.isLoading,
    isError: query.isError,
    error: query.error,
  }
}

export interface MyCertificatesParams {
  page: number // 1-based
  pageSize: number
  scope: CertificationScope
}

/**
 * The caller's own certificates (D-TRN-8): the employee is derived
 * from the linked member server-side, never a client employee id.
 */
export function useMyCertificatesQuery(
  orgId: string,
  { page, pageSize, scope }: MyCertificatesParams
) {
  const query = useListMyCertificates(
    orgId,
    {
      page,
      pageSize,
      validity: scope === "all" ? undefined : scope,
    },
    { query: { placeholderData: keepPreviousData } }
  )
  const responseData = query.data?.data
  const normalizedItems = useMemo(
    () =>
      responseData?.items
        ? (responseData.items as unknown as CertificationListItemDto[])
        : NO_CERTIFICATIONS,
    [responseData]
  )
  return {
    certifications: normalizedItems,
    total: responseData?.total ?? 0,
    isLoading: query.isLoading,
    isError: query.isError,
    error: query.error,
    refetch: query.refetch,
  }
}

export interface ExpiringCertificationsParams {
  page: number // 1-based
  pageSize: number
  withinDays?: number
  employeeId?: string
  courseId?: string
}

/**
 * Certifications expiring within the reminder window, computed in
 * the organization time zone (AC2, D-TRN-10). Already-expired rows
 * are flagged by their EXPIRED validity when the server includes
 * them.
 */
export function useExpiringCertificationsQuery(
  orgId: string,
  {
    page,
    pageSize,
    withinDays,
    employeeId,
    courseId,
  }: ExpiringCertificationsParams
) {
  const query = useListExpiringCertifications(
    orgId,
    {
      page,
      pageSize,
      withinDays,
      employeeId: employeeId || undefined,
      courseId: courseId || undefined,
    },
    { query: { placeholderData: keepPreviousData } }
  )
  const responseData = query.data?.data
  const normalizedItems = useMemo(
    () =>
      responseData?.items
        ? (responseData.items as unknown as CertificationListItemDto[])
        : NO_CERTIFICATIONS,
    [responseData]
  )
  return {
    certifications: normalizedItems,
    total: responseData?.total ?? 0,
    isLoading: query.isLoading,
    isError: query.isError,
    error: query.error,
    refetch: query.refetch,
  }
}

export interface MandatoryGapsParams {
  page: number // 1-based
  pageSize: number
  search: string
  courseId?: string
}

/** Mandatory-course gaps (D-TRN-9): active employees with no valid certification. */
export function useMandatoryGapsQuery(
  orgId: string,
  { page, pageSize, search, courseId }: MandatoryGapsParams
) {
  const trimmed = search.trim()
  const query = useListMandatoryTrainingGaps(
    orgId,
    {
      page,
      pageSize,
      search: trimmed ? trimmed : undefined,
      courseId: courseId || undefined,
    },
    { query: { placeholderData: keepPreviousData } }
  )
  const responseData = query.data?.data
  const normalizedItems = useMemo(
    () =>
      responseData?.items
        ? (responseData.items as unknown as MandatoryTrainingGapDto[])
        : NO_GAPS,
    [responseData]
  )
  return {
    gaps: normalizedItems,
    total: responseData?.total ?? 0,
    isLoading: query.isLoading,
    isError: query.isError,
    error: query.error,
    refetch: query.refetch,
  }
}

export interface CertificationRemindersParams {
  page: number // 1-based
  pageSize: number
  scope: CertificationReminderScope
  certificationId?: string
  employeeId?: string
}

export function useCertificationRemindersQuery(
  orgId: string,
  {
    page,
    pageSize,
    scope,
    certificationId,
    employeeId,
  }: CertificationRemindersParams
) {
  const query = useListCertificationReminders(
    orgId,
    {
      page,
      pageSize,
      status: scope === "all" ? undefined : scope,
      certificationId: certificationId || undefined,
      employeeId: employeeId || undefined,
    },
    { query: { placeholderData: keepPreviousData } }
  )
  const responseData = query.data?.data
  const normalizedItems = useMemo(
    () =>
      responseData?.items
        ? (responseData.items as unknown as CertificationReminderDto[])
        : NO_REMINDERS,
    [responseData]
  )
  return {
    reminders: normalizedItems,
    total: responseData?.total ?? 0,
    isLoading: query.isLoading,
    isError: query.isError,
    error: query.error,
    refetch: query.refetch,
  }
}

/** What the signed-in user may do; used ONLY to show/hide UI. */
export function useTrainingAbilities(orgId: string): TrainingAbilities {
  const query = useGetMyPermissions(orgId)
  const snapshot = query.data?.data
  return useMemo(() => {
    if (!snapshot) {
      return {
        canListCourses: false,
        canCreateCourse: false,
        canReadCourse: false,
        canUpdateCourse: false,
        canDeleteCourse: false,
        canListSessions: false,
        canCreateSession: false,
        canReadSession: false,
        canUpdateSession: false,
        canDeleteSession: false,
        canListEnrollments: false,
        canCreateEnrollment: false,
        canReadEnrollment: false,
        canUpdateEnrollment: false,
        canDeleteEnrollment: false,
        canListCertifications: false,
        canCreateCertification: false,
        canReadCertification: false,
        canUpdateCertification: false,
        canDeleteCertification: false,
        canListMandatoryGaps: false,
        canListReminders: false,
        canRunReminders: false,
      }
    }
    const s: PermissionSnapshot = {
      isOwner: snapshot.isOwner,
      statements: snapshot.statements.map(normalizeStatement),
    }
    return deriveTrainingAbilities(s)
  }, [snapshot])
}

const OPTIONS_PAGE_SIZE = 20

/**
 * Shared debounced-search state for the async combobox sources below:
 * nothing is fetched until the list is first opened.
 */
function useOptionsSearch() {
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

  return { open, search, committed, onSearchChange, onOpenChange }
}

/**
 * Courses as an async combobox source (session form, certification
 * form). Offset-paginated over `listTrainingCourses` — there is no
 * server options endpoint. `activeOnly` for scheduling a session;
 * recording a certification may reference an archived course.
 */
export function useCourseOptions(
  orgId: string,
  { activeOnly = false }: { activeOnly?: boolean } = {}
): AsyncOptionsSource {
  const { i18n } = useTranslation("training")
  const locale = i18n.language.startsWith("ar") ? "ar" : "en"
  const { open, search, committed, onSearchChange, onOpenChange } =
    useOptionsSearch()

  const query = useInfiniteQuery({
    queryKey: [
      ...getListTrainingCoursesQueryKey(orgId),
      "course-options",
      { search: committed, locale, activeOnly },
    ],
    queryFn: async ({ pageParam, signal }) => {
      const res = await listTrainingCourses(
        orgId,
        {
          page: pageParam,
          pageSize: OPTIONS_PAGE_SIZE,
          status: activeOnly ? "ACTIVE" : undefined,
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
          name: `${item.code} — ${locale === "ar" ? item.nameAr : item.nameEn}`,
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

/**
 * Sessions as an async combobox source (enrollment form).
 * Offset-paginated over `listTrainingSessions`, SCHEDULED sessions
 * only — enrolling is offered on a scheduled session.
 */
export function useTrainingSessionOptions(orgId: string): AsyncOptionsSource {
  const { i18n } = useTranslation("training")
  const locale = i18n.language.startsWith("ar") ? "ar" : "en"
  const { open, search, committed, onSearchChange, onOpenChange } =
    useOptionsSearch()

  const query = useInfiniteQuery({
    queryKey: [
      ...getListTrainingSessionsQueryKey(orgId),
      "session-options",
      { search: committed, locale },
    ],
    queryFn: async ({ pageParam, signal }) => {
      const res = await listTrainingSessions(
        orgId,
        {
          page: pageParam,
          pageSize: OPTIONS_PAGE_SIZE,
          status: "SCHEDULED",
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
        (page?.items ?? []).map((item) => {
          const title =
            locale === "ar"
              ? (item.titleAr ??
                item.courseNameAr ??
                item.titleEn ??
                item.courseNameEn)
              : (item.titleEn ??
                item.courseNameEn ??
                item.titleAr ??
                item.courseNameAr)
          const starts = new Date(item.startsAt)
          const when = Number.isNaN(starts.getTime())
            ? item.startsAt
            : starts.toLocaleDateString()
          return { id: item.id, name: `${title ?? item.id} — ${when}` }
        })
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

/**
 * Employees as an async combobox source (enrollment form,
 * certification form, session trainer picker). Cursor-paginated
 * employee options endpoint (option id = employee id), mirroring the
 * employee-module manager picker.
 */
export function useTrainingEmployeeOptions(orgId: string): AsyncOptionsSource {
  const { open, search, committed, onSearchChange, onOpenChange } =
    useOptionsSearch()

  const query = useInfiniteQuery({
    queryKey: [
      ...getEmployeeOptionsQueryKey(orgId),
      "training-employee-options",
      { search: committed },
    ],
    queryFn: async ({ pageParam, signal }) => {
      const res = await employeeOptions(
        orgId,
        {
          limit: OPTIONS_PAGE_SIZE,
          cursor: pageParam,
          search: committed || undefined,
        },
        { signal }
      )
      return res.data
    },
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (lastPage) => lastPage.nextCursor ?? undefined,
    enabled: Boolean(orgId) && open,
    staleTime: 60_000,
    placeholderData: keepPreviousData,
  })

  const options = useMemo(() => {
    const byId = new Map<string, ComboboxOption>()
    for (const page of query.data?.pages ?? []) {
      for (const item of page.items) {
        byId.set(item.id, { id: item.id, name: item.name })
      }
    }
    return [...byId.values()]
  }, [query.data])

  const { fetchNextPage, refetch } = query
  const loadMore = useCallback(() => void fetchNextPage(), [fetchNextPage])
  const retry = useCallback(() => void refetch(), [refetch])

  return {
    options,
    isLoading: query.isLoading,
    isSearching: search !== committed || query.isPlaceholderData,
    isError: query.isError,
    hasNextPage: query.hasNextPage && !query.isPlaceholderData,
    isFetchingNextPage: query.isFetchingNextPage,
    fetchNextPage: loadMore,
    retry,
    search,
    onSearchChange,
    onOpenChange,
  }
}

/* ------------------------------ mutations ------------------------------ */

function useInvalidateTraining(orgId: string) {
  const queryClient = useQueryClient()
  return useCallback(
    (ids?: {
      courseId?: string
      sessionId?: string
      enrollmentId?: string
      certificationId?: string
    }) =>
      Promise.all([
        queryClient.invalidateQueries({
          queryKey: getListTrainingCoursesQueryKey(orgId),
        }),
        queryClient.invalidateQueries({
          queryKey: getListTrainingSessionsQueryKey(orgId),
        }),
        queryClient.invalidateQueries({
          queryKey: getListTrainingEnrollmentsQueryKey(orgId),
        }),
        queryClient.invalidateQueries({
          queryKey: getListHrCertificationsQueryKey(orgId),
        }),
        queryClient.invalidateQueries({
          queryKey: getListMyCertificatesQueryKey(orgId),
        }),
        queryClient.invalidateQueries({
          queryKey: getListExpiringCertificationsQueryKey(orgId),
        }),
        queryClient.invalidateQueries({
          queryKey: getListMandatoryTrainingGapsQueryKey(orgId),
        }),
        queryClient.invalidateQueries({
          queryKey: getListCertificationRemindersQueryKey(orgId),
        }),
        ids?.courseId
          ? queryClient.invalidateQueries({
              queryKey: getGetTrainingCourseQueryKey(orgId, ids.courseId),
            })
          : Promise.resolve(),
        ids?.sessionId
          ? queryClient.invalidateQueries({
              queryKey: getGetTrainingSessionQueryKey(orgId, ids.sessionId),
            })
          : Promise.resolve(),
        ids?.enrollmentId
          ? queryClient.invalidateQueries({
              queryKey: getGetTrainingEnrollmentQueryKey(
                orgId,
                ids.enrollmentId
              ),
            })
          : Promise.resolve(),
        ids?.certificationId
          ? queryClient.invalidateQueries({
              queryKey: getGetHrCertificationQueryKey(
                orgId,
                ids.certificationId
              ),
            })
          : Promise.resolve(),
      ]),
    [queryClient, orgId]
  )
}

/** `mutateAsync({ orgId, data })` — a course is created ACTIVE. */
export function useCreateCourseMutation(orgId: string) {
  const invalidate = useInvalidateTraining(orgId)
  return useCreateTrainingCourse({
    mutation: { onSuccess: () => invalidate() },
  })
}

/** `mutateAsync({ orgId, courseId, data })` — archive/un-archive via PATCH status. */
export function useUpdateCourseMutation(orgId: string) {
  const invalidate = useInvalidateTraining(orgId)
  return useUpdateTrainingCourse({
    mutation: {
      onSuccess: (_res, vars) => invalidate({ courseId: vars.courseId }),
    },
  })
}

/** `mutateAsync({ orgId, courseId })` — refused while referenced (409). */
export function useDeleteCourseMutation(orgId: string) {
  const invalidate = useInvalidateTraining(orgId)
  return useDeleteTrainingCourse({
    mutation: { onSuccess: () => invalidate() },
  })
}

/** `mutateAsync({ orgId, data })` — a session is created DRAFT. */
export function useCreateTrainingSessionMutation(orgId: string) {
  const invalidate = useInvalidateTraining(orgId)
  return useCreateTrainingSession({
    mutation: { onSuccess: () => invalidate() },
  })
}

/** `mutateAsync({ orgId, sessionId, data })` — schedule/complete/cancel via PATCH status. */
export function useUpdateTrainingSessionMutation(orgId: string) {
  const invalidate = useInvalidateTraining(orgId)
  return useUpdateTrainingSession({
    mutation: {
      onSuccess: (_res, vars) => invalidate({ sessionId: vars.sessionId }),
    },
  })
}

/** `mutateAsync({ orgId, sessionId })` — DRAFT with no enrollments only. */
export function useDeleteTrainingSessionMutation(orgId: string) {
  const invalidate = useInvalidateTraining(orgId)
  return useDeleteTrainingSession({
    mutation: { onSuccess: () => invalidate() },
  })
}

/**
 * `mutateAsync({ orgId, data })` — capacity is enforced inside the
 * enrollment transaction (AC1: HR_TRAINING_SESSION_FULL).
 */
export function useCreateEnrollmentMutation(orgId: string) {
  const invalidate = useInvalidateTraining(orgId)
  return useCreateTrainingEnrollment({
    mutation: { onSuccess: () => invalidate() },
  })
}

/** `mutateAsync({ orgId, enrollmentId, data })` — attendance/result/cancel via PATCH. */
export function useUpdateEnrollmentMutation(orgId: string) {
  const invalidate = useInvalidateTraining(orgId)
  return useUpdateTrainingEnrollment({
    mutation: {
      onSuccess: (_res, vars) =>
        invalidate({ enrollmentId: vars.enrollmentId }),
    },
  })
}

/** `mutateAsync({ orgId, enrollmentId })` — soft delete. */
export function useDeleteEnrollmentMutation(orgId: string) {
  const invalidate = useInvalidateTraining(orgId)
  return useDeleteTrainingEnrollment({
    mutation: { onSuccess: () => invalidate() },
  })
}

/** `mutateAsync({ orgId, data })` — renewal is a new row (D-TRN-6). */
export function useCreateCertificationMutation(orgId: string) {
  const invalidate = useInvalidateTraining(orgId)
  return useCreateHrCertification({
    mutation: { onSuccess: () => invalidate() },
  })
}

/** `mutateAsync({ orgId, certificationId, data })` — revoke sets revokedAt via PATCH. */
export function useUpdateCertificationMutation(orgId: string) {
  const invalidate = useInvalidateTraining(orgId)
  return useUpdateHrCertification({
    mutation: {
      onSuccess: (_res, vars) =>
        invalidate({ certificationId: vars.certificationId }),
    },
  })
}

/** `mutateAsync({ orgId, certificationId })` — soft void; refused while referenced. */
export function useDeleteCertificationMutation(orgId: string) {
  const invalidate = useInvalidateTraining(orgId)
  return useDeleteHrCertification({
    mutation: { onSuccess: () => invalidate() },
  })
}

/**
 * `mutateAsync({ orgId, data: {} })` — manual reminder run (AC3,
 * D-TRN-11): one in-app reminder per certification + lead time,
 * idempotent on re-run.
 */
export function useRunCertificationRemindersMutation(orgId: string) {
  const invalidate = useInvalidateTraining(orgId)
  return useRunCertificationReminders({
    mutation: { onSuccess: () => invalidate() },
  })
}
