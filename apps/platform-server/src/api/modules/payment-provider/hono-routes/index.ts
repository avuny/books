import { createRoute } from "@hono/zod-openapi"
import { createOpenAPIRouter, handleResult } from "@avuny/hono"
import { globalErrorResponses } from "@avuny/utils"
import {
  CreatePaymentProviderSchema,
  PaymentProviderErrorCode as Code,
  PaymentProviderListSchema,
  PaymentProviderParamsSchema,
  PaymentProviderSchema,
  PlatformAuthErrorCode as AuthCode,
  PlatformManagementErrorCode as MgmtCode,
  UpdatePaymentProviderSchema,
} from "@avuny/contracts/platform-admin"
import {
  paymentProviderErrorsHttpMap,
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
  createPaymentProvider,
  listPaymentProviders,
  updatePaymentProvider,
} from "../payment-provider.service.js"

const errorMap = {
  ...paymentProviderErrorsHttpMap,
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

/** Payment gateways registry: list, create, update (A5-04). Secret values never pass through here. */
export const createPaymentProviderRoutes = ({
  db,
  requireAuth,
}: PlatformAuthRouteDeps) => {
  const router = createOpenAPIRouter()
  const need = (key: Parameters<typeof createRequirePlatformPermission>[1]) =>
    [requireAuth, createRequirePlatformPermission(db, key)] as [
      typeof requireAuth,
      ReturnType<typeof createRequirePlatformPermission>,
    ]
  const opts = {
    successStatus: 200 as const,
    errorMap,
    moduleName: "payment-provider",
  }

  const list = createRoute({
    method: "get",
    path: "/payment-providers",
    operationId: "platformListPaymentProviders",
    tags: ["payment-provider"],
    summary: "Payment gateways",
    middleware: need("read:platform-payment-provider"),
    responses: { ...base, 200: jsonOk("Gateways", PaymentProviderListSchema) },
  })
  router.use(honoPath(list.path), requireAuth)
  router.openapi(list, async (c) =>
    handleResult({ c, result: await listPaymentProviders(db), ...opts })
  )

  const create = createRoute({
    method: "post",
    path: "/payment-providers",
    operationId: "platformCreatePaymentProvider",
    tags: ["payment-provider"],
    summary: "Add a gateway row (created disabled)",
    middleware: need("update:platform-payment-provider"),
    request: {
      body: {
        content: {
          "application/json": { schema: CreatePaymentProviderSchema },
        },
      },
    },
    responses: { ...base, 200: jsonOk("Gateway", PaymentProviderSchema) },
  })
  router.use(honoPath(create.path), requireAuth)
  router.openapi(create, async (c) =>
    handleResult({
      c,
      result: await createPaymentProvider(
        db,
        c.get("platformAdmin"),
        c.req.valid("json"),
        getRequestContext(c)
      ),
      ...opts,
    })
  )

  const update = createRoute({
    method: "patch",
    path: "/payment-providers/{providerId}",
    operationId: "platformUpdatePaymentProvider",
    tags: ["payment-provider"],
    summary: "Enable, disable or edit a gateway",
    middleware: need("update:platform-payment-provider"),
    request: {
      params: PaymentProviderParamsSchema,
      body: {
        content: {
          "application/json": { schema: UpdatePaymentProviderSchema },
        },
      },
    },
    responses: { ...base, 200: jsonOk("Gateway", PaymentProviderSchema) },
  })
  router.use(honoPath(update.path), requireAuth)
  router.openapi(update, async (c) =>
    handleResult({
      c,
      result: await updatePaymentProvider(
        db,
        c.get("platformAdmin"),
        c.req.valid("param").providerId,
        c.req.valid("json"),
        getRequestContext(c)
      ),
      ...opts,
    })
  )

  return router
}

export const paymentProviderRoutes = createPaymentProviderRoutes({
  db: defaultDb,
  requireAuth: createRequirePlatformAuth(defaultDb),
})
