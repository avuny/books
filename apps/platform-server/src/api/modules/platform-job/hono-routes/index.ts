import { createRoute } from "@hono/zod-openapi"
import { createOpenAPIRouter, handleResult } from "@avuny/hono"
import { globalErrorResponses } from "@avuny/utils"
import {
  PlatformJobErrorCode as Code,
  PlatformJobListSchema,
  PlatformJobParamsSchema,
  PlatformJobRunListSchema,
  PlatformJobRunSchema,
  PlatformJobSchema,
  PlatformAuthErrorCode as AuthCode,
  PlatformManagementErrorCode as MgmtCode,
  UpdatePlatformJobSchema,
} from "@avuny/contracts/platform-admin"
import {
  platformJobErrorsHttpMap,
  platformManagementErrorsHttpMap,
} from "../../platform-admin/platform-management.errors.js"
import {
  createRequirePlatformAuth,
  createRequirePlatformPermission,
  getRequestContext,
} from "../../platform-auth/platform-auth.middleware.js"
import {
  honoPath,
  jsonError,
  jsonOk,
  type PlatformAuthRouteDeps,
} from "../../platform-auth/hono-routes/_shared.js"
import { db as defaultDb } from "../../../db.js"
import {
  listPlatformJobRuns,
  listPlatformJobs,
  runPlatformJobNow,
  updatePlatformJob,
} from "../platform-job.service.js"
import { platformJobRegistry } from "../platform-job.jobs.js"
import type { JobRegistry } from "../platform-job.dispatcher.js"

const errorMap = {
  ...platformJobErrorsHttpMap,
  ...platformManagementErrorsHttpMap,
}
const codes = Object.values(Code) as [string, ...string[]]
const base = {
  404: jsonError("Not found", codes),
  409: jsonError("Conflict", codes),
  422: jsonError("Invalid", codes),
  401: jsonError("Unauthenticated", [AuthCode.UNAUTHENTICATED]),
  403: jsonError("Permission denied", [MgmtCode.PERMISSION_DENIED, ...codes]),
  ...globalErrorResponses,
}

/** Scheduled jobs: list, edit schedule and parameters, run now, history (A6-04). */
export const createPlatformJobRoutes = ({
  db,
  requireAuth,
  registry = platformJobRegistry,
}: PlatformAuthRouteDeps & { registry?: JobRegistry }) => {
  const router = createOpenAPIRouter()
  const need = (key: Parameters<typeof createRequirePlatformPermission>[1]) =>
    [requireAuth, createRequirePlatformPermission(db, key)] as [
      typeof requireAuth,
      ReturnType<typeof createRequirePlatformPermission>,
    ]
  const opts = {
    successStatus: 200 as const,
    errorMap,
    moduleName: "platform-job",
  }

  const list = createRoute({
    method: "get",
    path: "/platform-jobs",
    operationId: "platformListJobs",
    tags: ["platform-job"],
    summary: "Scheduled jobs",
    middleware: need("read:platform-job"),
    responses: { ...base, 200: jsonOk("Jobs", PlatformJobListSchema) },
  })
  router.use(honoPath(list.path), requireAuth)
  router.openapi(list, async (c) =>
    handleResult({ c, result: await listPlatformJobs(db, registry), ...opts })
  )

  const update = createRoute({
    method: "patch",
    path: "/platform-jobs/{jobKey}",
    operationId: "platformUpdateJob",
    tags: ["platform-job"],
    summary: "Enable, disable, reschedule or change parameters",
    middleware: need("update:platform-job"),
    request: {
      params: PlatformJobParamsSchema,
      body: {
        content: { "application/json": { schema: UpdatePlatformJobSchema } },
      },
    },
    responses: { ...base, 200: jsonOk("Job", PlatformJobSchema) },
  })
  router.use(honoPath(update.path), requireAuth)
  router.openapi(update, async (c) =>
    handleResult({
      c,
      result: await updatePlatformJob(
        db,
        registry,
        c.get("platformAdmin"),
        c.req.valid("param").jobKey,
        c.req.valid("json"),
        getRequestContext(c)
      ),
      ...opts,
    })
  )

  const run = createRoute({
    method: "post",
    path: "/platform-jobs/{jobKey}/run",
    operationId: "platformRunJobNow",
    tags: ["platform-job"],
    summary: "Run a job once now with its stored parameters",
    middleware: need("run:platform-job"),
    request: { params: PlatformJobParamsSchema },
    responses: { ...base, 200: jsonOk("Run", PlatformJobRunSchema) },
  })
  router.use(honoPath(run.path), requireAuth)
  router.openapi(run, async (c) =>
    handleResult({
      c,
      result: await runPlatformJobNow(
        db,
        registry,
        c.get("platformAdmin"),
        c.req.valid("param").jobKey,
        getRequestContext(c)
      ),
      ...opts,
    })
  )

  const runs = createRoute({
    method: "get",
    path: "/platform-jobs/{jobKey}/runs",
    operationId: "platformListJobRuns",
    tags: ["platform-job"],
    summary: "Run history, newest first",
    middleware: need("read:platform-job"),
    request: { params: PlatformJobParamsSchema },
    responses: { ...base, 200: jsonOk("Runs", PlatformJobRunListSchema) },
  })
  router.use(honoPath(runs.path), requireAuth)
  router.openapi(runs, async (c) =>
    handleResult({
      c,
      result: await listPlatformJobRuns(
        db,
        registry,
        c.req.valid("param").jobKey
      ),
      ...opts,
    })
  )

  return router
}

export const platformJobRoutes = createPlatformJobRoutes({
  db: defaultDb,
  requireAuth: createRequirePlatformAuth(defaultDb),
})
