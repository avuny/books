import { logHttpRequest } from "@avuny/hono"
import type { ErrorHandler } from "hono"
import { HTTPException } from "hono/http-exception"

/*
 * Unhandled errors in the Hono app: uncaught exceptions and unhandled promise rejections. It logs the
 * error and returns the standardized JSON envelope with a 500 status code.
 *
 * One exception, because it is not an unhandled error at all (#2105): Hono's own JSON body parser
 * throws `HTTPException(400)` from `validator("json", ...)` when the request body is not parseable.
 * That happens before zod runs, so the router's `validationHook` never sees it, and this handler used
 * to answer 500 for a caller's malformed body - which reads to a client as "retry later" and puts a
 * caller error into server-error monitoring.
 *
 * A 400 is reported as what it is, in the same envelope the validation hook uses, so a client that
 * already handles `VALIDATION_ERROR` needs no new case. Everything else - every 5xx, and any other
 * status Hono might raise - keeps the 500 path below, deliberately: widening this to all 4xx would
 * change the contract for 401/403/404 responses the app raises itself, which is a separate decision.
 */
export const onError: ErrorHandler = (err, c) => {
  if (err instanceof HTTPException && err.status === 400) {
    logHttpRequest({
      c,
      level: "warn",
      error: err,
      msg: "malformed_request_body",
    })

    return c.json(
      {
        success: false,
        type: "validation",
        code: "VALIDATION_ERROR",
        message: err.message || "Malformed JSON in request body",
      },
      400
    )
  }

  logHttpRequest({
    c,
    level: "error",
    error: err,
    msg: err.message,
  })

  return c.json(
    {
      success: false,
      type: "server",
      code: "SERVER_ERROR",
      message: "Internal server error",
    },
    500
  )
}
