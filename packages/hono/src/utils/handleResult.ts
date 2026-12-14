import { z } from "@avuny/zod"
import { ContentfulStatusCode } from "hono/utils/http-status"
import { Context } from "hono"
import { Result, resultToSuccessResponse } from "@avuny/utils"
import { logHttpRequest } from "../create-log.js"

type ErrorKey<M extends string, E extends string> = `${M}:errors.${E}`

/**
 * Builds the message for a code the route's error map cannot answer.
 *
 * It names the method, the path, the module and the code, because the point of the guard is that the
 * person reading the failure does not have to work out which of 114 route maps dropped it.
 */
const unmappedCodeMessage = (c: Context, moduleName: string, code: string) =>
  `Unmapped domain error code \`${code}\` on ${c.req.method} ${c.req.path} (module \`${moduleName}\`).\n` +
  `The route's rawErrorMap has no entry for it, so the response fell through to a generic 500 whose body ` +
  `names a domain code - a contract that contradicts itself (#1473, #1474). Add the entry to that route's ` +
  `rawErrorMap (status, message, and the route's declared responses), or narrow the map to the codes the ` +
  `service path can actually return.`

/**
 * True only in an explicit test or development build.
 *
 * Deliberately not `!== "production"`: a runtime that sets no `NODE_ENV` at all must stay off, because
 * the cost of being wrong here is a guard that fails a live request.
 */
const unmappedCodeGuardIsOn = () => {
  const env = typeof process === "undefined" ? undefined : process.env?.NODE_ENV
  return env === "test" || env === "development"
}

export function handleResult<
  T,
  E extends string,
  S extends ContentfulStatusCode,
  SE extends ContentfulStatusCode,
  ModuleName extends string,
>({
  c,
  errorMap,
  result,
  successStatus,
  errorTrans,
  onError,
  onSuccess,
  moduleName,
}: {
  c: Context
  result: Result<T, E>
  successStatus: S
  /**
   * The codes this route can answer, and not necessarily every code its service can return.
   *
   * It used to be a full `Record<E, ...>`, which every route satisfied with
   * `as unknown as Record<...>` - an assertion that the map was complete. It was not: #1473 shipped
   * a 500 whose body named a domain code the route could not answer, and the cast is why the
   * compiler said nothing. `Partial` says what these maps already are, and the unmapped-code guard
   * is what catches a missing entry, at the first test that exercises the path.
   */
  errorMap: Partial<Record<E, { statusCode: SE; responseMessage: string }>>

  onSuccess?: (result: T) => void
  onError?: (error: E) => void
  errorTrans?: (key: ErrorKey<typeof moduleName, E>) => string
  moduleName: ModuleName
}) {
  if (!result.success) {
    const mapped = errorMap[result.error]

    // A code this map cannot answer is a programming error, not a server fault: the map is declared
    // complete by a cast, so TypeScript cannot see the gap and the 500 body ends up naming a domain
    // code the status calls a server error (#1473). Test and development builds fail loudly here, so
    // the first test that exercises the path fails with the route and the code in the message;
    // production keeps the old behaviour, because a guard must never fail a live request.
    if (!mapped && unmappedCodeGuardIsOn()) {
      throw new Error(unmappedCodeMessage(c, moduleName, result.error))
    }

    const errMsg =
      errorTrans?.(`${moduleName}:errors.${result.error}`) ||
      mapped?.responseMessage ||
      "An error occurred"

    // Built inline rather than through `resultToErrorResponse`, which requires a complete map: the
    // branch below only runs when `mapped` is defined, so the response is the same and no assertion
    // is needed to say so.
    const err = mapped
      ? {
          body: {
            success: false as const,
            code: result.error,
            message: errMsg,
            type: "domain" as const,
          },
          status: mapped.statusCode,
        }
      : {
          body: {
            success: false as const,
            code: result.error,
            message: errMsg,
            type: "domain" as const, // Fixes OpenAPI schema requirement
          },
          status: 500 as SE,
        }

    onError?.(result.error)

    logHttpRequest({
      c,
      level: "info",
      error: result.error,
      msg: result.msg,
      meta: result.meta,
    })

    return c.json(
      { ...err.body, message: errMsg || err.body.message },
      err.status
    )
  }

  onSuccess?.(result.data)

  const ok = resultToSuccessResponse(result.data, successStatus)
  logHttpRequest({
    c,
    level: "info",
    msg: result.msg,
    meta: result.meta,
  })

  return c.json(ok.body, ok.status)
}

const ErrorResponseSchema = z.object({
  message: z.string(),
})

export function mapErrorsToResponses<
  T extends Record<string, { statusCode: number; responseMessage: string }>,
>(errorMap: T) {
  const responses: Record<number, any> = {}

  for (const error of Object.values(errorMap)) {
    responses[error.statusCode] ??= {
      description: "Error",
      content: {
        "application/json": {
          schema: ErrorResponseSchema,
          example: { message: error.responseMessage },
        },
      },
    }
  }

  return responses
}
