import { createOpenAPIRouter } from "@avuny/hono"
import { requireAuth } from "../../auth/index.js"
import { orgStructureService } from "../deps.js"
import type { RouteDeps } from "./module-routes.types.js"
import { createDepartmentRoute } from "./create-department.route.js"
import { listDepartmentsRoute } from "./list-departments.route.js"
import { departmentOptionsRoute } from "./department-options.route.js"
import { getDepartmentRoute } from "./get-department.route.js"
import { updateDepartmentRoute } from "./update-department.route.js"
import { deleteDepartmentRoute } from "./delete-department.route.js"
import { createPositionRoute } from "./create-position.route.js"
import { listPositionsRoute } from "./list-positions.route.js"
import { positionOptionsRoute } from "./position-options.route.js"
import { getPositionRoute } from "./get-position.route.js"
import { updatePositionRoute } from "./update-position.route.js"
import { deletePositionRoute } from "./delete-position.route.js"
import { createBranchRoute } from "./create-branch.route.js"
import { listBranchesRoute } from "./list-branches.route.js"
import { branchOptionsRoute } from "./branch-options.route.js"
import { getBranchRoute } from "./get-branch.route.js"
import { updateBranchRoute } from "./update-branch.route.js"
import { deleteBranchRoute } from "./delete-branch.route.js"
import { createGradeRoute } from "./create-grade.route.js"
import { listGradesRoute } from "./list-grades.route.js"
import { gradeOptionsRoute } from "./grade-options.route.js"
import { getGradeRoute } from "./get-grade.route.js"
import { updateGradeRoute } from "./update-grade.route.js"
import { deleteGradeRoute } from "./delete-grade.route.js"
import { getOrgChartRoute } from "./get-org-chart.route.js"

export const createOrgStructureRoutes = (deps: RouteDeps) => {
  const router = createOpenAPIRouter()

  // The static /options paths are registered before the parameterized
  // /{id} paths so they can never be shadowed by them.
  router.route("/", listDepartmentsRoute(deps))
  router.route("/", departmentOptionsRoute(deps))
  router.route("/", createDepartmentRoute(deps))
  router.route("/", getDepartmentRoute(deps))
  router.route("/", updateDepartmentRoute(deps))
  router.route("/", deleteDepartmentRoute(deps))
  router.route("/", listPositionsRoute(deps))
  router.route("/", positionOptionsRoute(deps))
  router.route("/", createPositionRoute(deps))
  router.route("/", getPositionRoute(deps))
  router.route("/", updatePositionRoute(deps))
  router.route("/", deletePositionRoute(deps))
  router.route("/", listBranchesRoute(deps))
  router.route("/", branchOptionsRoute(deps))
  router.route("/", createBranchRoute(deps))
  router.route("/", getBranchRoute(deps))
  router.route("/", updateBranchRoute(deps))
  router.route("/", deleteBranchRoute(deps))
  router.route("/", listGradesRoute(deps))
  router.route("/", gradeOptionsRoute(deps))
  router.route("/", createGradeRoute(deps))
  router.route("/", getGradeRoute(deps))
  router.route("/", updateGradeRoute(deps))
  router.route("/", deleteGradeRoute(deps))
  router.route("/", getOrgChartRoute(deps))

  return router
}

export const orgStructureRoutes = createOrgStructureRoutes({
  service: orgStructureService,
  requireAuth,
})

export default orgStructureRoutes
