/**
 * The only file in this module that knows the shape of the generated API
 * client (`@/api`). Everything else consumes the normalized values returned here.
 *
 * RECONCILED (Bot-007, 2026-12-05): the operationIds, DTOs and field
 * names match `packages/contracts/src/expenses` exactly. The server sends
 * no denormalized employee / category names — display names are
 * resolved client-side (`useEmployeeNames` / `useExpenseCategoryNames`).
 * There is no claim / advance / loan delete (D-EXP-1: cancel instead),
 * no separate approve/reject calls (`decideExpenseClaim` /
 * `decideExpenseAdvance` / `decideExpenseLoan` cover both), and no
 * payroll reimbursement until #469 merges (AC4: PAYROLL is refused with
 * HR_EXPENSE_CLAIM_PAYROLL_REIMBURSEMENT_REFUSED). Action responses wrap
 * the document (`{ claim }` / `{ advance }` / `{ loan }`) while
 * create / get / update / submit return the bare DTO. List visibility
 * ("mine" / "reports" / "all") is enforced by the server from the
 * caller's grants (D-EMP-8); there is no scope query param. Balances
 * need a concrete employeeId: there is no "my employee" endpoint in v1,
 * so a balances query without an employee is disabled and the UI shows
 * its empty state.
 */
import { useCallback, useMemo } from "react"
import { useTranslation } from "react-i18next"
import { keepPreviousData, useQueryClient } from "@tanstack/react-query"
import {
  EMPLOYEE_OPTION_MAX_LIMIT,
  hasPermission,
  type OptionListResponse,
  type PermissionSnapshot,
  type PermissionStatement,
} from "@avuny/contracts"
import type { AsyncOptionsSource } from "@workspace/ui/blocks/form"

import {
  getGetExpenseAdvanceQueryKey,
  getGetExpenseCategoryQueryKey,
  getGetExpenseClaimQueryKey,
  getGetExpenseLoanQueryKey,
  getListExpenseAdvanceOptionsQueryKey,
  getListExpenseAdvancesQueryKey,
  getListExpenseCategoriesQueryKey,
  getListExpenseCategoryOptionsQueryKey,
  getListExpenseClaimsQueryKey,
  getListExpenseLoanInstallmentsQueryKey,
  getListExpenseLoanOptionsQueryKey,
  getListExpenseLoansQueryKey,
  listExpenseAdvanceOptions,
  listExpenseCategoryOptions,
  listExpenseLoanOptions,
  useCancelExpenseAdvance,
  useCancelExpenseClaim,
  useCancelExpenseLoan,
  useCreateExpenseAdvance,
  useCreateExpenseCategory,
  useCreateExpenseClaim,
  useCreateExpenseLoan,
  useDecideExpenseAdvance,
  useDecideExpenseClaim,
  useDecideExpenseLoan,
  useDeleteExpenseCategory,
  useDisburseExpenseLoan,
  useEmployeeOptions,
  useGetExpenseAdvance,
  useGetExpenseCategory,
  useGetExpenseClaim,
  useGetExpenseEmployeeBalance,
  useGetExpenseLoan,
  useGetMyPermissions,
  useGiveExpenseAdvance,
  useListExpenseAdvances,
  useListExpenseCategories,
  useListExpenseClaims,
  useListExpenseLoanInstallments,
  useListExpenseLoans,
  useListOrganizationUsers,
  useReimburseExpenseClaim,
  useRecoverExpenseAdvance,
  useSettleExpenseAdvance,
  useSubmitExpenseAdvance,
  useSubmitExpenseClaim,
  useSubmitExpenseLoan,
  useUpdateExpenseAdvance,
  useUpdateExpenseCategory,
  useUpdateExpenseClaim,
  useUpdateExpenseLoan,
} from "@/api"
import { useCursorOptions } from "@/features/lib/options/use-cursor-options"

import { deriveExpenseAbilities } from "./lib/expenses-permissions.js"
import { getExpenseCategoryDisplayName } from "./lib/expense-preview.js"
import type {
  ExpenseAbilities,
  ExpenseAdvanceDto,
  ExpenseAdvanceScope,
  ExpenseCategoryDto,
  ExpenseCategoryScope,
  ExpenseClaimDto,
  ExpenseClaimLineDto,
  ExpenseClaimScope,
  ExpenseEmployeeBalanceDto,
  ExpenseLoanDto,
  ExpenseLoanInstallmentDto,
  ExpenseLoanScope,
} from "./types.js"

const NO_CLAIMS: ExpenseClaimDto[] = []
const NO_ADVANCES: ExpenseAdvanceDto[] = []
const NO_LOANS: ExpenseLoanDto[] = []
const NO_INSTALLMENTS: ExpenseLoanInstallmentDto[] = []
const NO_CATEGORIES: ExpenseCategoryDto[] = []

export function normalizeStatement(s: {
  effect?: string
  resource: string
  action: string
  resourceId?: string
}): PermissionStatement {
  return {
    effect: s.effect === "deny" ? ("deny" as const) : ("allow" as const),
    resource: s.resource as PermissionStatement["resource"],
    action: s.action as PermissionStatement["action"],
    resourceId: s.resourceId ?? "*",
  }
}

/* ------------------------------ normalizers ------------------------------ */

/** The generated client already returns the contracts DTO shape. */
export type RawExpenseClaim = ExpenseClaimDto

export function normalizeExpenseClaimLine(
  data: ExpenseClaimLineDto
): ExpenseClaimLineDto {
  return {
    id: data.id,
    orgId: data.orgId,
    claimId: data.claimId,
    categoryId: data.categoryId,
    expenseDate: data.expenseDate,
    description: data.description,
    amountMinor: data.amountMinor,
    createdAt: data.createdAt,
    updatedAt: data.updatedAt,
    deletedAt: data.deletedAt,
  }
}

export function normalizeExpenseClaim(data: RawExpenseClaim): ExpenseClaimDto {
  return {
    id: data.id,
    orgId: data.orgId,
    employeeId: data.employeeId,
    currency: data.currency,
    totalAmountMinor: data.totalAmountMinor,
    status: data.status,
    lines: data.lines.map((line) => normalizeExpenseClaimLine(line)),
    note: data.note,
    requestedBy: data.requestedBy,
    decidedBy: data.decidedBy,
    decidedAt: data.decidedAt,
    decisionNote: data.decisionNote,
    reimbursedAt: data.reimbursedAt,
    reimbursementMethod: data.reimbursementMethod,
    createdAt: data.createdAt,
    updatedAt: data.updatedAt,
    deletedAt: data.deletedAt,
  }
}

export type RawExpenseAdvance = ExpenseAdvanceDto

export function normalizeExpenseAdvance(
  data: RawExpenseAdvance
): ExpenseAdvanceDto {
  return {
    id: data.id,
    orgId: data.orgId,
    employeeId: data.employeeId,
    amountMinor: data.amountMinor,
    settledAmountMinor: data.settledAmountMinor,
    balanceMinor: data.balanceMinor,
    currency: data.currency,
    purpose: data.purpose,
    status: data.status,
    requestedBy: data.requestedBy,
    decidedBy: data.decidedBy,
    decidedAt: data.decidedAt,
    decisionNote: data.decisionNote,
    givenAt: data.givenAt,
    settledAt: data.settledAt,
    createdAt: data.createdAt,
    updatedAt: data.updatedAt,
    deletedAt: data.deletedAt,
  }
}

export type RawExpenseLoan = ExpenseLoanDto

export function normalizeExpenseLoanInstallment(
  data: ExpenseLoanInstallmentDto
): ExpenseLoanInstallmentDto {
  return {
    id: data.id,
    orgId: data.orgId,
    loanId: data.loanId,
    sequence: data.sequence,
    dueDate: data.dueDate,
    amountMinor: data.amountMinor,
    status: data.status,
    paidAt: data.paidAt,
    payrollRunId: data.payrollRunId,
    createdAt: data.createdAt,
    updatedAt: data.updatedAt,
  }
}

export function normalizeExpenseLoan(data: RawExpenseLoan): ExpenseLoanDto {
  return {
    id: data.id,
    orgId: data.orgId,
    employeeId: data.employeeId,
    principalMinor: data.principalMinor,
    outstandingMinor: data.outstandingMinor,
    currency: data.currency,
    purpose: data.purpose,
    installmentCount: data.installmentCount,
    status: data.status,
    installments: data.installments.map((installment) =>
      normalizeExpenseLoanInstallment(installment)
    ),
    firstDueDate: data.firstDueDate,
    requestedBy: data.requestedBy,
    decidedBy: data.decidedBy,
    decidedAt: data.decidedAt,
    decisionNote: data.decisionNote,
    disbursedAt: data.disbursedAt,
    createdAt: data.createdAt,
    updatedAt: data.updatedAt,
    deletedAt: data.deletedAt,
  }
}

export type RawExpenseCategory = ExpenseCategoryDto

export function normalizeExpenseCategory(
  data: RawExpenseCategory
): ExpenseCategoryDto {
  return {
    id: data.id,
    orgId: data.orgId,
    code: data.code,
    nameEn: data.nameEn,
    nameAr: data.nameAr,
    descriptionEn: data.descriptionEn,
    descriptionAr: data.descriptionAr,
    expenseMappingKey: data.expenseMappingKey,
    requiresReceipt: data.requiresReceipt,
    approvalThresholdMinor: data.approvalThresholdMinor,
    status: data.status,
    createdAt: data.createdAt,
    updatedAt: data.updatedAt,
    deletedAt: data.deletedAt,
  }
}

export type RawExpenseEmployeeBalance = ExpenseEmployeeBalanceDto

export function normalizeExpenseEmployeeBalance(
  data: RawExpenseEmployeeBalance
): ExpenseEmployeeBalanceDto {
  return {
    employeeId: data.employeeId,
    currency: data.currency,
    openClaimsMinor: data.openClaimsMinor,
    unreimbursedApprovedMinor: data.unreimbursedApprovedMinor,
    openAdvancesMinor: data.openAdvancesMinor,
    openLoansMinor: data.openLoansMinor,
    asOfDate: data.asOfDate,
  }
}

/* -------------------------------- queries -------------------------------- */

export interface ExpenseClaimListParams {
  page: number // 1-based
  pageSize: number
  scope: ExpenseClaimScope
  search: string
  employeeId?: string
  categoryId?: string
}

export function useExpenseClaimListQuery(
  orgId: string,
  {
    page,
    pageSize,
    scope,
    search,
    employeeId,
    categoryId,
  }: ExpenseClaimListParams
) {
  const trimmed = search.trim()
  const query = useListExpenseClaims(
    orgId,
    {
      page,
      pageSize,
      status: scope === "all" ? undefined : scope,
      employeeId: employeeId || undefined,
      categoryId: categoryId || undefined,
      search: trimmed ? trimmed : undefined,
    },
    { query: { placeholderData: keepPreviousData } }
  )

  const responseData = query.data?.data
  const normalizedItems = useMemo(
    () =>
      responseData?.items
        ? responseData.items.map((item) => normalizeExpenseClaim(item))
        : NO_CLAIMS,
    [responseData]
  )

  return {
    claims: normalizedItems,
    total: responseData?.total ?? 0,
    isLoading: query.isLoading,
    isError: query.isError,
    error: query.error,
    refetch: query.refetch,
  }
}

export function useExpenseClaim(orgId: string, expenseClaimId: string) {
  const query = useGetExpenseClaim(orgId, expenseClaimId, {
    query: { enabled: Boolean(orgId) && Boolean(expenseClaimId) },
  })
  const raw = query.data?.data
  const claim = useMemo(() => (raw ? normalizeExpenseClaim(raw) : null), [raw])
  return {
    claim,
    isLoading: query.isLoading,
    error: query.error,
    refetch: query.refetch,
  }
}

export interface ExpenseAdvanceListParams {
  page: number // 1-based
  pageSize: number
  scope: ExpenseAdvanceScope
  search: string
  employeeId?: string
}

export function useExpenseAdvanceListQuery(
  orgId: string,
  { page, pageSize, scope, search, employeeId }: ExpenseAdvanceListParams
) {
  const trimmed = search.trim()
  const query = useListExpenseAdvances(
    orgId,
    {
      page,
      pageSize,
      status: scope === "all" ? undefined : scope,
      employeeId: employeeId || undefined,
      search: trimmed ? trimmed : undefined,
    },
    { query: { placeholderData: keepPreviousData } }
  )

  const responseData = query.data?.data
  const normalizedItems = useMemo(
    () =>
      responseData?.items
        ? responseData.items.map((item) => normalizeExpenseAdvance(item))
        : NO_ADVANCES,
    [responseData]
  )

  return {
    advances: normalizedItems,
    total: responseData?.total ?? 0,
    isLoading: query.isLoading,
    isError: query.isError,
    error: query.error,
    refetch: query.refetch,
  }
}

export function useExpenseAdvance(orgId: string, expenseAdvanceId: string) {
  const query = useGetExpenseAdvance(orgId, expenseAdvanceId, {
    query: { enabled: Boolean(orgId) && Boolean(expenseAdvanceId) },
  })
  const raw = query.data?.data
  const advance = useMemo(
    () => (raw ? normalizeExpenseAdvance(raw) : null),
    [raw]
  )
  return {
    advance,
    isLoading: query.isLoading,
    error: query.error,
    refetch: query.refetch,
  }
}

export interface ExpenseLoanListParams {
  page: number // 1-based
  pageSize: number
  scope: ExpenseLoanScope
  search: string
  employeeId?: string
}

export function useExpenseLoanListQuery(
  orgId: string,
  { page, pageSize, scope, search, employeeId }: ExpenseLoanListParams
) {
  const trimmed = search.trim()
  const query = useListExpenseLoans(
    orgId,
    {
      page,
      pageSize,
      status: scope === "all" ? undefined : scope,
      employeeId: employeeId || undefined,
      search: trimmed ? trimmed : undefined,
    },
    { query: { placeholderData: keepPreviousData } }
  )

  const responseData = query.data?.data
  const normalizedItems = useMemo(
    () =>
      responseData?.items
        ? responseData.items.map((item) => normalizeExpenseLoan(item))
        : NO_LOANS,
    [responseData]
  )

  return {
    loans: normalizedItems,
    total: responseData?.total ?? 0,
    isLoading: query.isLoading,
    isError: query.isError,
    error: query.error,
    refetch: query.refetch,
  }
}

export function useExpenseLoan(orgId: string, expenseLoanId: string) {
  const query = useGetExpenseLoan(orgId, expenseLoanId, {
    query: { enabled: Boolean(orgId) && Boolean(expenseLoanId) },
  })
  const raw = query.data?.data
  const loan = useMemo(() => (raw ? normalizeExpenseLoan(raw) : null), [raw])
  return {
    loan,
    isLoading: query.isLoading,
    error: query.error,
    refetch: query.refetch,
  }
}

export function useExpenseLoanInstallmentsQuery(
  orgId: string,
  expenseLoanId: string,
  params: { page: number; pageSize: number }
) {
  const query = useListExpenseLoanInstallments(
    orgId,
    expenseLoanId,
    { page: params.page, pageSize: params.pageSize },
    { query: { placeholderData: keepPreviousData } }
  )
  const responseData = query.data?.data
  const normalizedItems = useMemo(
    () =>
      responseData?.items
        ? responseData.items.map((item) =>
            normalizeExpenseLoanInstallment(item)
          )
        : NO_INSTALLMENTS,
    [responseData]
  )
  return {
    installments: normalizedItems,
    total: responseData?.total ?? 0,
    isLoading: query.isLoading,
    isError: query.isError,
    error: query.error,
  }
}

export interface ExpenseCategoryListParams {
  page: number // 1-based
  pageSize: number
  scope: ExpenseCategoryScope
  search: string
}

export function useExpenseCategoryListQuery(
  orgId: string,
  { page, pageSize, scope, search }: ExpenseCategoryListParams
) {
  const trimmed = search.trim()
  const query = useListExpenseCategories(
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
        ? responseData.items.map((item) => normalizeExpenseCategory(item))
        : NO_CATEGORIES,
    [responseData]
  )

  return {
    categories: normalizedItems,
    total: responseData?.total ?? 0,
    isLoading: query.isLoading,
    isError: query.isError,
    error: query.error,
    refetch: query.refetch,
  }
}

export function useExpenseCategory(orgId: string, expenseCategoryId: string) {
  const query = useGetExpenseCategory(orgId, expenseCategoryId, {
    query: { enabled: Boolean(orgId) && Boolean(expenseCategoryId) },
  })
  const raw = query.data?.data
  const category = useMemo(
    () => (raw ? normalizeExpenseCategory(raw) : null),
    [raw]
  )
  return { category, isLoading: query.isLoading, error: query.error }
}

/**
 * Employee expense statement for one employee. `employeeId` is required
 * by the server (`ExpenseEmployeeBalanceQuerySchema`); without it the
 * query stays disabled and the caller shows its empty state. There is
 * no "my employee" endpoint in v1, so "mine" cannot resolve to an id
 * here — see the PR body open question.
 */
export function useExpenseEmployeeBalanceQuery(
  orgId: string,
  params: { employeeId?: string | null; asOfDate?: string },
  options?: { enabled?: boolean }
) {
  const employeeId = params.employeeId ?? null
  const query = useGetExpenseEmployeeBalance(
    orgId,
    {
      employeeId: employeeId ?? "",
      asOfDate: params.asOfDate,
    },
    {
      query: {
        placeholderData: keepPreviousData,
        enabled: (options?.enabled ?? true) && employeeId !== null,
      },
    }
  )
  const raw = query.data?.data
  const balance = useMemo(
    () => (raw ? normalizeExpenseEmployeeBalance(raw) : null),
    [raw]
  )
  return {
    balance,
    isLoading: query.isLoading,
    isError: query.isError,
    error: query.error,
  }
}

/** What the signed-in user may do; used ONLY to show/hide UI. */
export function useExpenseAbilities(orgId: string): ExpenseAbilities {
  const query = useGetMyPermissions(orgId)
  const snapshot = query.data?.data
  return useMemo(() => {
    if (!snapshot) {
      return {
        canListClaims: false,
        canCreateClaim: false,
        canReadClaim: false,
        canUpdateClaim: false,
        canApproveClaim: false,
        canReimburseClaim: false,
        canReadAllClaims: false,
        canListAdvances: false,
        canCreateAdvance: false,
        canReadAdvance: false,
        canUpdateAdvance: false,
        canApproveAdvance: false,
        canReadAllAdvances: false,
        canListLoans: false,
        canCreateLoan: false,
        canReadLoan: false,
        canUpdateLoan: false,
        canApproveLoan: false,
        canReadAllLoans: false,
        canListCategories: false,
        canCreateCategory: false,
        canReadCategory: false,
        canUpdateCategory: false,
        canDeleteCategory: false,
        canReadSensitive: false,
      }
    }
    const s: PermissionSnapshot = {
      isOwner: snapshot.isOwner,
      statements: snapshot.statements.map(normalizeStatement),
    }
    return deriveExpenseAbilities(s)
  }, [snapshot])
}

/**
 * Expense categories as an async combobox source (claim-line and
 * settle-form category pickers). Cursor-paginated over the server
 * options endpoint (ACTIVE only by default) — there is no need to page
 * `listExpenseCategories` here. The options endpoint returns the
 * English name (`nameEn`) ordered by name; `useExpenseCategoryNames`
 * (below) is the locale-aware display-name source for lists.
 */
export function useExpenseCategoryOptions(orgId: string): AsyncOptionsSource {
  return useCursorOptions({
    queryKey: getListExpenseCategoryOptionsQueryKey(orgId),
    fetchPage: async ({ cursor, search, limit, signal }) => {
      const res = await listExpenseCategoryOptions(
        orgId,
        { limit, cursor, search },
        { signal }
      )
      return res.data as OptionListResponse
    },
  })
}

/**
 * Expense loans as an async combobox source (final-settlement source
 * picker, #2049). Cursor-paginated newest first over the loans options
 * endpoint; the box shows the label the server composes (employee,
 * principal, first due date) because a loan has no name of its own.
 */
export function useExpenseLoanOptions(orgId: string): AsyncOptionsSource {
  return useCursorOptions({
    queryKey: getListExpenseLoanOptionsQueryKey(orgId),
    fetchPage: async ({ cursor, search, limit, signal }) => {
      const res = await listExpenseLoanOptions(
        orgId,
        { limit, cursor, search },
        { signal }
      )
      return res.data as OptionListResponse
    },
  })
}

/**
 * Expense advances as an async combobox source (#2049) — the same
 * picker, labelled with the amount and the request date.
 */
export function useExpenseAdvanceOptions(orgId: string): AsyncOptionsSource {
  return useCursorOptions({
    queryKey: getListExpenseAdvanceOptionsQueryKey(orgId),
    fetchPage: async ({ cursor, search, limit, signal }) => {
      const res = await listExpenseAdvanceOptions(
        orgId,
        { limit, cursor, search },
        { signal }
      )
      return res.data as OptionListResponse
    },
  })
}

/**
 * Expense-category display names in the UI locale. First page only; a
 * category outside it falls back to the `unknownCategory` copy.
 */
export function useExpenseCategoryNames(orgId: string): {
  getExpenseCategoryName: (expenseCategoryId: string) => string | null
} {
  const { i18n } = useTranslation("expenses")
  const locale = i18n.language
  const query = useListExpenseCategories(
    orgId,
    { page: 1, pageSize: 100 },
    { query: { placeholderData: keepPreviousData } }
  )
  const byId = useMemo(() => {
    const map = new Map<string, string>()
    for (const item of query.data?.data.items ?? []) {
      map.set(item.id, getExpenseCategoryDisplayName(item, locale))
    }
    return map
  }, [query.data, locale])
  const getExpenseCategoryName = useCallback(
    (expenseCategoryId: string) => byId.get(expenseCategoryId) ?? null,
    [byId]
  )
  return { getExpenseCategoryName }
}

/**
 * Employee display names (list/detail employee columns).
 * First options page only; an employee outside it falls back to the
 * `unknownEmployee` copy. Same pattern as the leave module's
 * `useEmployeeNames`.
 */
export function useEmployeeNames(orgId: string): {
  getEmployeeName: (employeeId: string) => string | null
} {
  const query = useEmployeeOptions(
    orgId,
    { limit: EMPLOYEE_OPTION_MAX_LIMIT },
    { query: { placeholderData: keepPreviousData } }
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
    [byId]
  )
  return { getEmployeeName }
}

const APPROVER_NAME_PAGE_SIZE = 100

/**
 * Approver display names for the claims list (#1607). `decidedBy` is a
 * user id, so the only display name is the member directory's username,
 * read through the caller's own `read:organization-user` grant. Without
 * that grant the query never runs and every approver falls back to the
 * list's "name not shown" copy: the list shows a permitted name or a
 * readable fallback, never the raw id. First members page only, same
 * trade-off as `useEmployeeNames`.
 */
export function useApproverNames(orgId: string): {
  getApproverName: (userId: string) => string | null
} {
  const permissions = useGetMyPermissions(orgId)
  const canReadMembers = useMemo(() => {
    const snapshot = permissions.data?.data
    if (!snapshot) return false
    const normalized: PermissionSnapshot = {
      isOwner: snapshot.isOwner,
      statements: snapshot.statements.map(normalizeStatement),
    }
    return hasPermission(normalized, "read:organization-user")
  }, [permissions.data])

  const query = useListOrganizationUsers(
    orgId,
    { page: 1, pageSize: APPROVER_NAME_PAGE_SIZE },
    { query: { enabled: canReadMembers, placeholderData: keepPreviousData } }
  )
  const byId = useMemo(() => {
    const map = new Map<string, string>()
    for (const item of query.data?.data.items ?? []) {
      map.set(item.userId, item.username)
    }
    return map
  }, [query.data])
  const getApproverName = useCallback(
    (userId: string) => byId.get(userId) ?? null,
    [byId]
  )
  return { getApproverName }
}

/* ------------------------------- mutations ------------------------------- */

function useInvalidateExpenses(orgId: string) {
  const queryClient = useQueryClient()
  return useCallback(
    (
      expenseClaimId?: string,
      expenseAdvanceId?: string,
      expenseLoanId?: string,
      expenseCategoryId?: string
    ) =>
      Promise.all([
        queryClient.invalidateQueries({
          queryKey: getListExpenseClaimsQueryKey(orgId),
        }),
        queryClient.invalidateQueries({
          queryKey: getListExpenseAdvancesQueryKey(orgId),
        }),
        queryClient.invalidateQueries({
          queryKey: getListExpenseLoansQueryKey(orgId),
        }),
        queryClient.invalidateQueries({
          queryKey: getListExpenseCategoriesQueryKey(orgId),
        }),
        queryClient.invalidateQueries({
          queryKey: getListExpenseCategoryOptionsQueryKey(orgId),
        }),
        // Balances are keyed per employee; invalidate by the URL prefix
        // so every employee's statement refreshes.
        queryClient.invalidateQueries({
          queryKey: [
            `/api/expenses/organizations/${orgId}/hr/expense-balances`,
          ],
        }),
        expenseClaimId
          ? queryClient.invalidateQueries({
              queryKey: getGetExpenseClaimQueryKey(orgId, expenseClaimId),
            })
          : Promise.resolve(),
        expenseAdvanceId
          ? queryClient.invalidateQueries({
              queryKey: getGetExpenseAdvanceQueryKey(orgId, expenseAdvanceId),
            })
          : Promise.resolve(),
        expenseLoanId
          ? queryClient.invalidateQueries({
              queryKey: getGetExpenseLoanQueryKey(orgId, expenseLoanId),
            })
          : Promise.resolve(),
        expenseLoanId
          ? queryClient.invalidateQueries({
              queryKey: getListExpenseLoanInstallmentsQueryKey(
                orgId,
                expenseLoanId
              ),
            })
          : Promise.resolve(),
        expenseCategoryId
          ? queryClient.invalidateQueries({
              queryKey: getGetExpenseCategoryQueryKey(orgId, expenseCategoryId),
            })
          : Promise.resolve(),
      ]),
    [queryClient, orgId]
  )
}

/** `mutateAsync({ orgId, data })` */
export function useCreateExpenseClaimMutation(orgId: string) {
  const invalidate = useInvalidateExpenses(orgId)
  return useCreateExpenseClaim({ mutation: { onSuccess: () => invalidate() } })
}

/** `mutateAsync({ orgId, expenseClaimId, data })` */
export function useUpdateExpenseClaimMutation(orgId: string) {
  const invalidate = useInvalidateExpenses(orgId)
  return useUpdateExpenseClaim({
    mutation: {
      onSuccess: (_res, vars) => invalidate(vars.expenseClaimId),
    },
  })
}

/** `mutateAsync({ orgId, expenseClaimId })` */
export function useSubmitExpenseClaimMutation(orgId: string) {
  const invalidate = useInvalidateExpenses(orgId)
  return useSubmitExpenseClaim({
    mutation: {
      onSuccess: (_res, vars) => invalidate(vars.expenseClaimId),
    },
  })
}

/**
 * `mutateAsync({ orgId, expenseClaimId, data: { decision, note? } })`.
 * Covers approve AND reject: `decision: "APPROVED"` approves,
 * `decision: "REJECTED"` rejects (D-EXP-2: a rejection logs
 * `hr_expense_claim.updated`, there is no `rejected` event).
 */
export function useDecideExpenseClaimMutation(orgId: string) {
  const invalidate = useInvalidateExpenses(orgId)
  return useDecideExpenseClaim({
    mutation: {
      onSuccess: (_res, vars) => invalidate(vars.expenseClaimId),
    },
  })
}

/** `mutateAsync({ orgId, expenseClaimId, data: { note? } })` */
export function useCancelExpenseClaimMutation(orgId: string) {
  const invalidate = useInvalidateExpenses(orgId)
  return useCancelExpenseClaim({
    mutation: {
      onSuccess: (_res, vars) => invalidate(vars.expenseClaimId),
    },
  })
}

/**
 * `mutateAsync({ orgId, expenseClaimId, data: { method, paymentAccountId? } })`.
 * PAYROLL is refused until #469 merges (AC4 open item); CASH / BANK
 * post `expense_reimbursement`.
 */
export function useReimburseExpenseClaimMutation(orgId: string) {
  const invalidate = useInvalidateExpenses(orgId)
  return useReimburseExpenseClaim({
    mutation: {
      onSuccess: (_res, vars) => invalidate(vars.expenseClaimId),
    },
  })
}

/** `mutateAsync({ orgId, data })` */
export function useCreateExpenseAdvanceMutation(orgId: string) {
  const invalidate = useInvalidateExpenses(orgId)
  return useCreateExpenseAdvance({
    mutation: { onSuccess: () => invalidate() },
  })
}

/** `mutateAsync({ orgId, expenseAdvanceId, data })` */
export function useUpdateExpenseAdvanceMutation(orgId: string) {
  const invalidate = useInvalidateExpenses(orgId)
  return useUpdateExpenseAdvance({
    mutation: {
      onSuccess: (_res, vars) => invalidate(undefined, vars.expenseAdvanceId),
    },
  })
}

/** `mutateAsync({ orgId, expenseAdvanceId })` */
export function useSubmitExpenseAdvanceMutation(orgId: string) {
  const invalidate = useInvalidateExpenses(orgId)
  return useSubmitExpenseAdvance({
    mutation: {
      onSuccess: (_res, vars) => invalidate(undefined, vars.expenseAdvanceId),
    },
  })
}

/** `mutateAsync({ orgId, expenseAdvanceId, data: { decision, note? } })` */
export function useDecideExpenseAdvanceMutation(orgId: string) {
  const invalidate = useInvalidateExpenses(orgId)
  return useDecideExpenseAdvance({
    mutation: {
      onSuccess: (_res, vars) => invalidate(undefined, vars.expenseAdvanceId),
    },
  })
}

/** `mutateAsync({ orgId, expenseAdvanceId, data: { note? } })` */
export function useCancelExpenseAdvanceMutation(orgId: string) {
  const invalidate = useInvalidateExpenses(orgId)
  return useCancelExpenseAdvance({
    mutation: {
      onSuccess: (_res, vars) => invalidate(undefined, vars.expenseAdvanceId),
    },
  })
}

/** `mutateAsync({ orgId, expenseAdvanceId, data: { method, paymentAccountId? } })` */
export function useGiveExpenseAdvanceMutation(orgId: string) {
  const invalidate = useInvalidateExpenses(orgId)
  return useGiveExpenseAdvance({
    mutation: {
      onSuccess: (_res, vars) => invalidate(undefined, vars.expenseAdvanceId),
    },
  })
}

/** `mutateAsync({ orgId, expenseAdvanceId, data: { amountMinor, categoryId, expenseDate, description } })` */
export function useSettleExpenseAdvanceMutation(orgId: string) {
  const invalidate = useInvalidateExpenses(orgId)
  return useSettleExpenseAdvance({
    mutation: {
      onSuccess: (_res, vars) => invalidate(undefined, vars.expenseAdvanceId),
    },
  })
}

/**
 * `mutateAsync({ orgId, expenseAdvanceId, data: { method, paymentAccountId? } })`.
 * Standalone recovery (D-EXP-3, accounting owner to confirm).
 */
export function useRecoverExpenseAdvanceMutation(orgId: string) {
  const invalidate = useInvalidateExpenses(orgId)
  return useRecoverExpenseAdvance({
    mutation: {
      onSuccess: (_res, vars) => invalidate(undefined, vars.expenseAdvanceId),
    },
  })
}

/** `mutateAsync({ orgId, data })` */
export function useCreateExpenseLoanMutation(orgId: string) {
  const invalidate = useInvalidateExpenses(orgId)
  return useCreateExpenseLoan({ mutation: { onSuccess: () => invalidate() } })
}

/** `mutateAsync({ orgId, expenseLoanId, data })` */
export function useUpdateExpenseLoanMutation(orgId: string) {
  const invalidate = useInvalidateExpenses(orgId)
  return useUpdateExpenseLoan({
    mutation: {
      onSuccess: (_res, vars) =>
        invalidate(undefined, undefined, vars.expenseLoanId),
    },
  })
}

/** `mutateAsync({ orgId, expenseLoanId })` */
export function useSubmitExpenseLoanMutation(orgId: string) {
  const invalidate = useInvalidateExpenses(orgId)
  return useSubmitExpenseLoan({
    mutation: {
      onSuccess: (_res, vars) =>
        invalidate(undefined, undefined, vars.expenseLoanId),
    },
  })
}

/** `mutateAsync({ orgId, expenseLoanId, data: { decision, note? } })` */
export function useDecideExpenseLoanMutation(orgId: string) {
  const invalidate = useInvalidateExpenses(orgId)
  return useDecideExpenseLoan({
    mutation: {
      onSuccess: (_res, vars) =>
        invalidate(undefined, undefined, vars.expenseLoanId),
    },
  })
}

/** `mutateAsync({ orgId, expenseLoanId, data: { note? } })` */
export function useCancelExpenseLoanMutation(orgId: string) {
  const invalidate = useInvalidateExpenses(orgId)
  return useCancelExpenseLoan({
    mutation: {
      onSuccess: (_res, vars) =>
        invalidate(undefined, undefined, vars.expenseLoanId),
    },
  })
}

/** `mutateAsync({ orgId, expenseLoanId, data: { method, paymentAccountId? } })` */
export function useDisburseExpenseLoanMutation(orgId: string) {
  const invalidate = useInvalidateExpenses(orgId)
  return useDisburseExpenseLoan({
    mutation: {
      onSuccess: (_res, vars) =>
        invalidate(undefined, undefined, vars.expenseLoanId),
    },
  })
}

/** `mutateAsync({ orgId, data })` */
export function useCreateExpenseCategoryMutation(orgId: string) {
  const invalidate = useInvalidateExpenses(orgId)
  return useCreateExpenseCategory({
    mutation: { onSuccess: () => invalidate() },
  })
}

/** `mutateAsync({ orgId, expenseCategoryId, data })` */
export function useUpdateExpenseCategoryMutation(orgId: string) {
  const invalidate = useInvalidateExpenses(orgId)
  return useUpdateExpenseCategory({
    mutation: {
      onSuccess: (_res, vars) =>
        invalidate(undefined, undefined, undefined, vars.expenseCategoryId),
    },
  })
}

/** `mutateAsync({ orgId, expenseCategoryId })` */
export function useDeleteExpenseCategoryMutation(orgId: string) {
  const invalidate = useInvalidateExpenses(orgId)
  return useDeleteExpenseCategory({
    mutation: { onSuccess: () => invalidate() },
  })
}
