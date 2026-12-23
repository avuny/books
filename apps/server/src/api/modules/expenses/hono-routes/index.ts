import { createOpenAPIRouter } from "@avuny/hono"
import { requireAuth } from "../../auth/index.js"
import { expensesService } from "../deps.js"
import type { RouteDeps } from "./module-routes.types.js"
import { createExpenseClaimRoute } from "./create-expense-claim.route.js"
import { listExpenseClaimsRoute } from "./list-expense-claims.route.js"
import { getExpenseClaimRoute } from "./get-expense-claim.route.js"
import { updateExpenseClaimRoute } from "./update-expense-claim.route.js"
import { submitExpenseClaimRoute } from "./submit-expense-claim.route.js"
import { decideExpenseClaimRoute } from "./decide-expense-claim.route.js"
import { cancelExpenseClaimRoute } from "./cancel-expense-claim.route.js"
import { reimburseExpenseClaimRoute } from "./reimburse-expense-claim.route.js"
import { repostExpenseClaimPostingRoute } from "./repost-expense-claim-posting.route.js"
import { createExpenseAdvanceRoute } from "./create-expense-advance.route.js"
import { listExpenseAdvancesRoute } from "./list-expense-advances.route.js"
import { getExpenseAdvanceRoute } from "./get-expense-advance.route.js"
import { updateExpenseAdvanceRoute } from "./update-expense-advance.route.js"
import { submitExpenseAdvanceRoute } from "./submit-expense-advance.route.js"
import { decideExpenseAdvanceRoute } from "./decide-expense-advance.route.js"
import { cancelExpenseAdvanceRoute } from "./cancel-expense-advance.route.js"
import { giveExpenseAdvanceRoute } from "./give-expense-advance.route.js"
import { settleExpenseAdvanceRoute } from "./settle-expense-advance.route.js"
import { recoverExpenseAdvanceRoute } from "./recover-expense-advance.route.js"
import { repostExpenseAdvancePostingRoute } from "./repost-expense-advance-posting.route.js"
import { createExpenseLoanRoute } from "./create-expense-loan.route.js"
import { listExpenseLoansRoute } from "./list-expense-loans.route.js"
import { getExpenseLoanRoute } from "./get-expense-loan.route.js"
import { updateExpenseLoanRoute } from "./update-expense-loan.route.js"
import { submitExpenseLoanRoute } from "./submit-expense-loan.route.js"
import { decideExpenseLoanRoute } from "./decide-expense-loan.route.js"
import { cancelExpenseLoanRoute } from "./cancel-expense-loan.route.js"
import { disburseExpenseLoanRoute } from "./disburse-expense-loan.route.js"
import { repostExpenseLoanPostingRoute } from "./repost-expense-loan-posting.route.js"
import { listExpenseLoanInstallmentsRoute } from "./list-expense-loan-installments.route.js"
import { createExpenseCategoryRoute } from "./create-expense-category.route.js"
import { listExpenseCategoriesRoute } from "./list-expense-categories.route.js"
import { listExpenseCategoryOptionsRoute } from "./list-expense-category-options.route.js"
import { listExpenseLoanOptionsRoute } from "./list-expense-loan-options.route.js"
import { listExpenseAdvanceOptionsRoute } from "./list-expense-advance-options.route.js"
import { getExpenseCategoryRoute } from "./get-expense-category.route.js"
import { updateExpenseCategoryRoute } from "./update-expense-category.route.js"
import { deleteExpenseCategoryRoute } from "./delete-expense-category.route.js"
import { getExpenseEmployeeBalanceRoute } from "./get-expense-employee-balance.route.js"

export const createExpensesRoutes = (deps: RouteDeps) => {
  const router = createOpenAPIRouter()

  router.route("/", createExpenseClaimRoute(deps))
  router.route("/", listExpenseClaimsRoute(deps))
  router.route("/", getExpenseClaimRoute(deps))
  router.route("/", updateExpenseClaimRoute(deps))
  router.route("/", submitExpenseClaimRoute(deps))
  router.route("/", decideExpenseClaimRoute(deps))
  router.route("/", cancelExpenseClaimRoute(deps))
  router.route("/", reimburseExpenseClaimRoute(deps))
  router.route("/", repostExpenseClaimPostingRoute(deps))
  router.route("/", createExpenseAdvanceRoute(deps))
  router.route("/", listExpenseAdvancesRoute(deps))
  // Same ordering rule as the loan options route above.
  router.route("/", listExpenseAdvanceOptionsRoute(deps))
  router.route("/", getExpenseAdvanceRoute(deps))
  router.route("/", updateExpenseAdvanceRoute(deps))
  router.route("/", submitExpenseAdvanceRoute(deps))
  router.route("/", decideExpenseAdvanceRoute(deps))
  router.route("/", cancelExpenseAdvanceRoute(deps))
  router.route("/", giveExpenseAdvanceRoute(deps))
  router.route("/", settleExpenseAdvanceRoute(deps))
  router.route("/", recoverExpenseAdvanceRoute(deps))
  router.route("/", repostExpenseAdvancePostingRoute(deps))
  router.route("/", createExpenseLoanRoute(deps))
  router.route("/", listExpenseLoansRoute(deps))
  // Before getExpenseLoanRoute: /loans/options would otherwise match
  // /loans/{expenseLoanId} and fail as a non-uuid id (422, seen in CI).
  router.route("/", listExpenseLoanOptionsRoute(deps))
  router.route("/", getExpenseLoanRoute(deps))
  router.route("/", updateExpenseLoanRoute(deps))
  router.route("/", submitExpenseLoanRoute(deps))
  router.route("/", decideExpenseLoanRoute(deps))
  router.route("/", cancelExpenseLoanRoute(deps))
  router.route("/", disburseExpenseLoanRoute(deps))
  router.route("/", repostExpenseLoanPostingRoute(deps))
  router.route("/", listExpenseLoanInstallmentsRoute(deps))
  router.route("/", createExpenseCategoryRoute(deps))
  router.route("/", listExpenseCategoriesRoute(deps))
  router.route("/", listExpenseCategoryOptionsRoute(deps))
  router.route("/", getExpenseCategoryRoute(deps))
  router.route("/", updateExpenseCategoryRoute(deps))
  router.route("/", deleteExpenseCategoryRoute(deps))
  router.route("/", getExpenseEmployeeBalanceRoute(deps))

  return router
}

export const expensesRoutes = createExpensesRoutes({
  service: expensesService,
  requireAuth,
})

export default expensesRoutes
