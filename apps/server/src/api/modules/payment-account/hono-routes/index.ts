import { createRoute } from "@hono/zod-openapi"
import { z } from "@avuny/zod"
import { createOpenAPIRouter } from "@avuny/hono"
import { globalErrorResponses } from "@avuny/utils"
import {
  CreatePaymentAccountBodySchema,
  PaymentAccountDtoSchema,
  PaymentAccountErrorCode as Code,
  PaymentAccountListResponseSchema,
  RoleErrorCode,
  SetPaymentAccountDefaultsBodySchema,
} from "@avuny/contracts"
import { requireAuth } from "../../auth/index.js"
import { requirePermission } from "../../role/role.middleware.js"
import { honoPath, jsonError, jsonOk } from "../../shared/route-helpers.js"
import { db } from "../../../db.js"
import {
  createPaymentAccount,
  deletePaymentAccount,
  listPaymentAccounts,
  setPaymentAccountDefaults,
} from "../payment-account.service.js"

const orgParams = z.object({ orgId: z.string().uuid() })
const idParams = z.object({ orgId: z.string().uuid(), id: z.string().uuid() })

const domainError = (description: string) => ({
  description,
  content: {
    "application/json": {
      schema: z.object({
        success: z.literal(false),
        type: z.string(),
        code: z.string(),
        message: z.string(),
      }),
    },
  },
})

const base = "/organizations/{orgId}/payment-accounts"

const listRoute = createRoute({
  method: "get",
  path: base,
  operationId: "listPaymentAccounts",
  tags: ["payment-account"],
  summary: "Cash and bank accounts of the organization",
  middleware: [requireAuth, requirePermission("read:accounting")] as const,
  request: { params: orgParams },
  responses: {
    200: jsonOk("Payment accounts", PaymentAccountListResponseSchema),
    403: jsonError("Forbidden", [RoleErrorCode.ROLE_PERMISSION_DENIED]),
    ...globalErrorResponses,
  },
})

const createRouteDef = createRoute({
  method: "post",
  path: base,
  operationId: "createPaymentAccount",
  tags: ["payment-account"],
  summary: "Mark a ledger account as a cash or bank account",
  middleware: [requireAuth, requirePermission("update:accounting")] as const,
  request: {
    params: orgParams,
    body: {
      content: {
        "application/json": { schema: CreatePaymentAccountBodySchema },
      },
      required: true,
    },
  },
  responses: {
    201: jsonOk("Created", PaymentAccountDtoSchema),
    403: jsonError("Forbidden", [RoleErrorCode.ROLE_PERMISSION_DENIED]),
    409: domainError("Already marked"),
    422: domainError("Not an active, postable asset account"),
    ...globalErrorResponses,
  },
})

const deleteRouteDef = createRoute({
  method: "delete",
  path: `${base}/{id}`,
  operationId: "deletePaymentAccount",
  tags: ["payment-account"],
  summary: "Remove the cash or bank mark. A default account cannot be removed",
  middleware: [requireAuth, requirePermission("update:accounting")] as const,
  request: { params: idParams },
  responses: {
    200: jsonOk("Removed", PaymentAccountListResponseSchema),
    403: jsonError("Forbidden", [RoleErrorCode.ROLE_PERMISSION_DENIED]),
    404: domainError("Not found"),
    409: domainError("Is a default account"),
    ...globalErrorResponses,
  },
})

const defaultsRoute = createRoute({
  method: "put",
  path: `${base}/defaults`,
  operationId: "setPaymentAccountDefaults",
  tags: ["payment-account"],
  summary: "Set the default receipt account and the default payment account",
  middleware: [requireAuth, requirePermission("update:accounting")] as const,
  request: {
    params: orgParams,
    body: {
      content: {
        "application/json": { schema: SetPaymentAccountDefaultsBodySchema },
      },
      required: true,
    },
  },
  responses: {
    200: jsonOk("Defaults set", PaymentAccountListResponseSchema),
    403: jsonError("Forbidden", [RoleErrorCode.ROLE_PERMISSION_DENIED]),
    404: domainError("Not found"),
    ...globalErrorResponses,
  },
})

const err = (code: string, message: string) => ({
  success: false as const,
  type: "domain",
  code,
  message,
})

export function createPaymentAccountRoutes() {
  const router = createOpenAPIRouter()
  for (const r of [listRoute, createRouteDef, deleteRouteDef, defaultsRoute])
    router.use(honoPath(r.path), requireAuth)

  router.openapi(listRoute, async (c) => {
    const { orgId } = c.req.valid("param")
    return c.json(
      {
        success: true as const,
        data: { items: await listPaymentAccounts(db, orgId) },
      },
      200
    )
  })

  router.openapi(createRouteDef, async (c) => {
    const { orgId } = c.req.valid("param")
    const { accountId, kind } = c.req.valid("json")
    const r = await createPaymentAccount(db, { orgId, accountId, kind })
    if (!r.ok) {
      if (r.code === Code.PAYMENT_ACCOUNT_ALREADY_MARKED)
        return c.json(
          err(r.code, "This account is already a cash or bank account."),
          409
        )
      return c.json(
        err(
          r.code,
          "The account must be an active asset account that allows posting."
        ),
        422
      )
    }
    return c.json({ success: true as const, data: r.data }, 201)
  })

  router.openapi(deleteRouteDef, async (c) => {
    const { orgId, id } = c.req.valid("param")
    const r = await deletePaymentAccount(db, { orgId, id })
    if (!r.ok) {
      if (r.code === Code.PAYMENT_ACCOUNT_NOT_FOUND)
        return c.json(err(r.code, "Payment account not found."), 404)
      return c.json(err(r.code, "Pick another default account first."), 409)
    }
    return c.json(
      {
        success: true as const,
        data: { items: await listPaymentAccounts(db, orgId) },
      },
      200
    )
  })

  router.openapi(defaultsRoute, async (c) => {
    const { orgId } = c.req.valid("param")
    const body = c.req.valid("json")
    const r = await setPaymentAccountDefaults(db, {
      orgId,
      receiptId: body.receiptPaymentAccountId,
      paymentId: body.paymentPaymentAccountId,
    })
    if (!r.ok) return c.json(err(r.code, "Payment account not found."), 404)
    return c.json(
      {
        success: true as const,
        data: { items: await listPaymentAccounts(db, orgId) },
      },
      200
    )
  })

  return router
}

export const paymentAccountRoutes = createPaymentAccountRoutes()
export default paymentAccountRoutes
