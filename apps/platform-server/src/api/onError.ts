import { logHttpRequest } from "@avuny/hono"
import type { ErrorHandler } from "hono"

// Unhandled errors: log and return the standard JSON error body with status 500.
export const onError: ErrorHandler = (err, c) => {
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
      // The body never carries the error text: a database message can quote a row value or a
      // constraint name. The detail stays in the log above (AC26, and the same rule as the API app).
      message: "Internal server error",
    },
    500
  )
}
