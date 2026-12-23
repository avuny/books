import { useCallback, useEffect, useMemo, useState } from "react"
import type { PaginationState } from "@tanstack/react-table"
import { Eye, Pencil, Trash2 } from "lucide-react"
import { useTranslation } from "react-i18next"

import {
  DataTable,
  DataTablePagination,
  DataTableSearch,
  DataTableToolbar,
  DataTableViewTabs,
  getTablePaginationProps,
  useDataTable,
  type RowAction,
} from "@workspace/ui/blocks/data-table"
import { parseApiError } from "@workspace/ui/lib/api-error"
import { ApiErrorState } from "@/components/query-error-state"

import { canDeleteCourse, canEditCourse } from "../lib/training-transitions.js"
import { useTrainingLabels } from "../lib/use-training-labels.js"
import {
  useCourseListQuery,
  useDeleteCourseMutation,
  useTrainingAbilities,
} from "../training-api.js"
import { COURSE_STATUSES } from "../types.js"
import type { CourseDto, CourseScope, CourseStatus } from "../types.js"
import { CourseButton, TrainingConfirmDialog } from "../forms/index.js"
import {
  createCourseColumns,
  type CourseColumnsCopy,
} from "./course-columns.js"

const SCOPES: readonly CourseScope[] = ["all", ...COURSE_STATUSES]

export type CourseListProps = {
  orgId: string
  /** The route decides how to navigate to the course page. */
  onViewCourse: (courseId: string) => void
  title?: string
  description?: string
  emptyTitle?: string
  emptyDescription?: string
  initialScope?: CourseScope
}

// Composition only: strings + API behavior wired into the pure data-table kit.
export function CourseList({
  orgId,
  onViewCourse,
  title,
  description,
  emptyTitle,
  emptyDescription,
  initialScope = "all",
}: CourseListProps) {
  const { t } = useTranslation("training")

  /* state */
  const [scope, setScope] = useState<CourseScope>(initialScope)
  const [search, setSearch] = useState("")
  const [pagination, setPagination] = useState<PaginationState>({
    pageIndex: 0,
    pageSize: 20,
  })
  const [courseToEdit, setCourseToEdit] = useState<CourseDto | null>(null)
  const [courseToDelete, setCourseToDelete] = useState<CourseDto | null>(null)
  const [actionError, setActionError] = useState<string | null>(null)

  const resetPage = useCallback(
    () => setPagination((c) => ({ ...c, pageIndex: 0 })),
    []
  )

  /* data */
  const { courses, total, isLoading, isError, error, refetch } =
    useCourseListQuery(orgId, {
      page: pagination.pageIndex + 1,
      pageSize: pagination.pageSize,
      scope,
      search,
    })
  const abilities = useTrainingAbilities(orgId)
  const { getCourseStatusLabel, getMandatoryLabel, pickName, formatDate } =
    useTrainingLabels()
  const deleteMutation = useDeleteCourseMutation(orgId)

  const getCourseName = useCallback(
    (course: CourseDto) =>
      pickName(course.nameEn, course.nameAr) ?? course.code,
    [pickName]
  )

  // Deleting the last row of the last page leaves an empty page: step back.
  useEffect(() => {
    if (!isLoading && courses.length === 0 && pagination.pageIndex > 0) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setPagination((c) => ({ ...c, pageIndex: c.pageIndex - 1 }))
    }
  }, [isLoading, courses.length, pagination.pageIndex])

  /* row actions: view -> edit -> delete */
  const getActions = useCallback(
    (course: CourseDto): RowAction[] => {
      const actions: RowAction[] = [
        {
          id: "view",
          label: t("actions.view"),
          icon: <Eye className="size-4" aria-hidden />,
          onSelect: () => onViewCourse(course.id),
        },
      ]
      if (abilities.canUpdateCourse && canEditCourse(course.status)) {
        actions.push({
          id: "edit",
          label: t("actions.edit"),
          icon: <Pencil className="size-4" aria-hidden />,
          onSelect: () => setCourseToEdit(course),
        })
      }
      if (abilities.canDeleteCourse && canDeleteCourse(course)) {
        actions.push({
          id: "delete",
          label: t("actions.delete"),
          icon: <Trash2 className="size-4" aria-hidden />,
          onSelect: () => setCourseToDelete(course),
        })
      }
      return actions
    },
    [t, onViewCourse, abilities.canUpdateCourse, abilities.canDeleteCourse]
  )

  /* columns + table */
  const columnsCopy: CourseColumnsCopy = useMemo(
    () => ({
      code: t("table.code"),
      name: t("table.name"),
      duration: t("table.duration"),
      provider: t("table.provider"),
      mandatory: t("table.mandatory"),
      status: t("table.status"),
      created: t("table.created"),
      actions: t("table.actions"),
      actionsFor: (name) => t("table.actionsFor").replace("{name}", name),
      getStatusLabel: getCourseStatusLabel,
      getMandatoryLabel,
      getCourseName,
      formatDate,
    }),
    [t, getCourseStatusLabel, getMandatoryLabel, getCourseName, formatDate]
  )

  const columns = useMemo(
    () => createCourseColumns({ copy: columnsCopy, getActions }),
    [columnsCopy, getActions]
  )

  const table = useDataTable<CourseDto>({
    data: courses,
    columns,
    getRowId: (course) => course.id,
    manual: true,
    rowCount: total,
    pagination,
    onPaginationChange: setPagination,
  })
  const paginationProps = getTablePaginationProps(table)

  /* confirm actions */
  const closeDialogs = () => {
    setCourseToDelete(null)
    setActionError(null)
  }

  const handleDelete = async () => {
    if (!courseToDelete) return
    setActionError(null)
    try {
      await deleteMutation.mutateAsync({ orgId, courseId: courseToDelete.id })
      closeDialogs()
    } catch (e) {
      // Rendered inside the confirm dialog, never behind the modal.
      setActionError(parseApiError(e).message || null)
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="min-w-0">
        <h1 className="text-xl font-semibold text-foreground">
          {title ?? t("list.courses.title")}
        </h1>
        <p className="text-sm text-muted-foreground">
          {description ?? t("list.courses.description")}
        </p>
      </div>

      <DataTableViewTabs
        ariaLabel={t("tabs.status.aria")}
        value={scope}
        onValueChange={(value) => {
          const next = SCOPES.find((item) => item === value)
          if (!next) return
          setScope(next)
          resetPage()
        }}
        tabs={SCOPES.map((item) => ({
          value: item,
          label:
            item === "all"
              ? t("tabs.status.all")
              : getCourseStatusLabel(item as CourseStatus),
        }))}
      />

      <DataTableToolbar
        search={
          <DataTableSearch
            value={search}
            onChange={(next) => {
              setSearch(next)
              resetPage()
            }}
            placeholder={t("list.courses.search.placeholder")}
            clearLabel={t("list.courses.search.clear")}
          />
        }
        actions={
          abilities.canCreateCourse ? <CourseButton orgId={orgId} /> : null
        }
      />

      <DataTable
        table={table}
        isLoading={isLoading}
        error={isError}

        errorState={
          // A failed fetch is not "nothing here yet" (#1049): say the request
          // failed and offer a retry instead of the empty copy.
          <ApiErrorState
            error={error}
            onRetry={() => refetch()}
            testId="course-list-error"
          />
        }
        staleErrorState={
          // The same failure after a successful load: the rows stay, and this strip says
          // they may be stale with the retry that clears it (#1282, #1295).
          <ApiErrorState
            error={error}
            onRetry={() => refetch()}
            testId="course-list-stale-error"
            variant="banner"
          />
        }

        onRowClick={(course) => onViewCourse(course.id)}

        emptyState={
          <div className="flex flex-col items-center gap-1 px-6 py-16 text-center">
            <p className="text-sm font-medium text-foreground">
              {emptyTitle ?? t("course.empty.title")}
            </p>
            <p className="text-sm text-muted-foreground">
              {emptyDescription ?? t("course.empty.description")}
            </p>
          </div>
        }
      />

      <DataTablePagination
        {...paginationProps}
        copy={{
          navLabel: t("pagination.nav"),
          previous: t("pagination.previous"),
          next: t("pagination.next"),
          rowsPerPage: t("pagination.rowsPerPage"),
          summary: ({ from, to, total: count }) =>
            t("pagination.summary")
              .replace("{from}", String(from))
              .replace("{to}", String(to))
              .replace("{total}", String(count)),
          pageOf: (page, pageCount) =>
            t("pagination.pageOf")
              .replace("{page}", String(page))
              .replace("{pageCount}", String(pageCount)),
          pageLabel: (page) =>
            t("pagination.goTo").replace("{page}", String(page)),
        }}
      />

      {courseToEdit ? (
        <CourseButton
          orgId={orgId}
          course={courseToEdit}
          onDone={() => setCourseToEdit(null)}
          defaultOpen
        />
      ) : null}

      <TrainingConfirmDialog
        open={courseToDelete !== null}
        onOpenChange={(open) => {
          if (!open) closeDialogs()
        }}
        title={t("course.delete.title")}
        description={
          courseToDelete
            ? t("course.delete.description").replace(
                "{name}",
                getCourseName(courseToDelete)
              )
            : ""
        }
        confirmLabel={t("actions.delete")}
        cancelLabel={t("actions.cancel")}
        onConfirm={handleDelete}
        isPending={deleteMutation.isPending}
        errorMessage={actionError}
      />
    </div>
  )
}
