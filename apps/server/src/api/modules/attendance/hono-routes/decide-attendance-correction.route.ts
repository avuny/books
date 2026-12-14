import { createRoute } from "@hono/zod-openapi"
import { z } from "@avuny/zod"
import { createOpenAPIRouter, handleResult, getRequestLocale } from "@avuny/hono"
import { globalErrorResponses } from "@avuny/utils"
import { trans } from "../../../intl/i18next.js"
import { attendanceErrorsHttpMap as errors } from "../attendance.errors.js"
import { roleErrorsHttpMap } from "../../role/index.js"
import { jsonError, jsonOk, honoPath } from "./_shared.js"
import {
  AttendanceErrorCode as Code,
  DecideAttendanceCorrectionResponseSchema,
  DecideAttendanceCorrectionSchema,
} from "@avuny/contracts/attendance"
import { RoleErrorCode } from "@avuny/contracts"
import type { RouteDeps } from "./module-routes.types.js"

const rawErrorMap = {
  ROLE_PERMISSION_DENIED: roleErrorsHttpMap.ROLE_PERMISSION_DENIED,
  HR_ATTENDANCE_MODULE_DISABLED: errors.HR_ATTENDANCE_MODULE_DISABLED,
  HR_ATTENDANCE_CORRECTION_NOT_FOUND: errors.HR_ATTENDANCE_CORRECTION_NOT_FOUND,
  HR_ATTENDANCE_CORRECTION_ALREADY_DECIDED: errors.HR_ATTENDANCE_CORRECTION_ALREADY_DECIDED,
  HR_ATTENDANCE_CORRECTION_SELF_APPROVAL: errors.HR_ATTENDANCE_CORRECTION_SELF_APPROVAL,
  HR_ATTENDANCE_RECORD_NOT_FOUND: errors.HR_ATTENDANCE_RECORD_NOT_FOUND,
  HR_ATTENDANCE_RECORD_NOT_OPEN: errors.HR_ATTENDANCE_RECORD_NOT_OPEN,
} as const

const errorMap = rawErrorMap as Record<
  Code | RoleErrorCode,
  (typeof rawErrorMap)[keyof typeof rawErrorMap]
>

export const decideAttendanceCorrectionRoute = ({ service, requireAuth }: RouteDeps) => {
  const router = createOpenAPIRouter()

  const route = createRoute({
    method: "post",
    path: "/organizations/{orgId}/hr/attendance/corrections/{correctionId}/decide",
    operationId: "decideAttendanceCorrection",
    tags: ["attendance"],
    summary: "Approve or reject an attendance correction (originals are kept — R3)",
    middleware: [requireAuth] as const,
    request: {
      params: z.object({ orgId: z.string().uuid(), correctionId: z.string().uuid() }),
      body: { content: { "application/json": { schema: DecideAttendanceCorrectionSchema } } },
    },
    responses: {
      200: jsonOk("Correction decided", DecideAttendanceCorrectionResponseSchema),
      403: jsonError("Forbidden", [
        RoleErrorCode.ROLE_PERMISSION_DENIED,
        Code.HR_ATTENDANCE_MODULE_DISABLED,
        Code.HR_ATTENDANCE_CORRECTION_SELF_APPROVAL,
      ]),
      404: jsonError("Not found", [
        Code.HR_ATTENDANCE_CORRECTION_NOT_FOUND,
        Code.HR_ATTENDANCE_RECORD_NOT_FOUND,
      ]),
      409: jsonError("Conflict", [
        Code.HR_ATTENDANCE_CORRECTION_ALREADY_DECIDED,
      ]),
      422: jsonError("Unprocessable entity", [
        Code.HR_ATTENDANCE_RECORD_NOT_OPEN,
      ]),
      ...globalErrorResponses,
    },
  })

  router.use(honoPath(route.path), requireAuth)

  router.openapi(route, async (c) => {
    const errorTrans = trans({ lang: getRequestLocale() })
    const user = c.get("user")
    const { orgId, correctionId } = c.req.valid("param")
    const body = c.req.valid("json")
    const result = await service.decideCorrection(user.id, orgId, correctionId, body)
    return handleResult({
      c,
      result,
      successStatus: 200,
      errorMap,
      errorTrans,
      moduleName: "attendance",
    })
  })

  return router
}

export default decideAttendanceCorrectionRoute
