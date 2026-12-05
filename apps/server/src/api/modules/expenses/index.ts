export { expensesRoutes, createExpensesRoutes } from "./hono-routes/index.js"
export {
  ExpenseErrorCode,
  expensesErrorsHttpMap,
  expensesPostingErrorsHttpMap,
} from "./expenses.errors.js"
export { expensesErrorMap } from "./expenses.error-map.js"
export { EXPENSES_PERMISSIONS } from "./expenses.permissions.js"
export { createExpensesService } from "./expenses.service.js"
export { createExpensesRepository } from "./expenses.repository.js"
export { expensesRules } from "./expenses.rules.js"
export {
  expensesService,
  getExpensesService,
  expensesRepository,
  getExpensesRepository,
} from "./deps.js"
export {
  createFakeExpensesRepository,
  makeExpenseCategoryRow,
  makeExpenseClaimRow,
  makeExpenseClaimLineRow,
  makeExpenseAdvanceRow,
  makeExpenseLoanRow,
  makeExpenseLoanInstallmentRow,
  makeEmployeeRow,
  FakeAccountingPort,
  FakeActivityLog,
  FakePermissionChecker,
  FakeModuleGate,
  FakeScopeResolver,
} from "./testing.js"
export type {
  ExpensesService,
  ExpensesServiceDeps,
  ExpensesRepository,
  PermissionChecker,
  ModuleGate,
  ScopeResolver,
  ExpensesScope,
  AccountingPort,
  ExpenseServiceCode,
  CanDisableBlocker,
  CanDisableResult,
  ActivityLog,
  ActivityLogEntry,
} from "./expenses.types.js"
