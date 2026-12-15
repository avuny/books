import { afterAll, beforeEach, describe, expect, it, vi } from "vitest"
import { ClientErrorStatusCode, fail, ok } from "@avuny/utils"
import { handleResult, mapErrorsToResponses } from "./utils/handleResult.js"
import { logHttpRequest } from "./create-log.js"

// Mock the logger
vi.mock("./create-log.js", () => ({
  logHttpRequest: vi.fn(),
}))

describe("handleResult", () => {
  const json = vi.fn()

  // Mock Hono Context
  const c = {
    json,
    var: {
      organizationId: "org-123",
      user: { id: "user-123" },
    },
    req: {
      path: "/products",
      method: "GET",
      url: "http://localhost/products",
    },
  } as any

  // Setup Mock Error Map
  const errorMap = {
    NOT_FOUND: {
      statusCode: 404,
      responseMessage: "Resource not found",
    },
    CONFLICT: {
      statusCode: 409,
      responseMessage: "Resource already exists",
    },
  } satisfies Record<
    "NOT_FOUND" | "CONFLICT",
    { statusCode: ClientErrorStatusCode; responseMessage: string }
  >

  beforeEach(() => {
    vi.clearAllMocks()
  })

  describe("success", () => {
    it("returns a successful JSON response", () => {
      const result = ok({
        data: { id: "123" },
        msg: "Resource retrieved",
      })

      const response = handleResult({
        c,
        result,
        errorMap,
        successStatus: 200,
        moduleName: "products",
      })

      expect(response).toBe(json.mock.results[0]?.value)
      expect(json).toHaveBeenCalledWith(
        { success: true, data: { id: "123" } },
        200
      )
    })

    it("uses the provided success status code", () => {
      const result = ok({
        data: { id: "123" },
        msg: "Resource created",
      })

      handleResult({
        c,
        result,
        errorMap,
        successStatus: 201,
        moduleName: "products",
      })

      expect(json).toHaveBeenCalledWith(
        { success: true, data: { id: "123" } },
        201
      )
    })

    it("calls onSuccess with the result data", () => {
      const onSuccess = vi.fn()
      const data = { id: "123", name: "Product" }
      const result = ok({ data, msg: "Resource retrieved" })

      handleResult({
        c,
        result,
        errorMap,
        successStatus: 200,
        moduleName: "products",
        onSuccess,
      })

      expect(onSuccess).toHaveBeenCalledOnce()
      expect(onSuccess).toHaveBeenCalledWith(data)
    })

    it("does not call onError on success", () => {
      const onError = vi.fn()
      const result = ok({ data: { id: "123" }, msg: "Resource retrieved" })

      handleResult({
        c,
        result,
        errorMap,
        successStatus: 200,
        moduleName: "products",
        onError,
      })

      expect(onError).not.toHaveBeenCalled()
    })

    it("logs a successful request", () => {
      const result = ok({
        data: { id: "123" },
        msg: "Resource retrieved",
        meta: { source: "api" },
      })

      handleResult({
        c,
        result,
        errorMap,
        successStatus: 200,
        moduleName: "products",
      })

      expect(logHttpRequest).toHaveBeenCalledOnce()
      expect(logHttpRequest).toHaveBeenCalledWith({
        c,
        level: "info",
        msg: "Resource retrieved",
        meta: { source: "api" },
      })
    })
  })

  describe("error", () => {
    it("returns the mapped error response", () => {
      const result = fail({
        error: "NOT_FOUND",
        msg: "Product was not found",
      })

      handleResult({
        c,
        result,
        errorMap,
        successStatus: 200,
        moduleName: "products",
      })

      expect(json).toHaveBeenCalledWith(
        expect.objectContaining({
          success: false,
          code: "NOT_FOUND",
          message: "Resource not found",
        }),
        404
      )
    })

    it("uses the translated error message when errorTrans is provided", () => {
      const result = fail({
        error: "NOT_FOUND",
        msg: "Product was not found",
      })

      const errorTrans = vi.fn().mockReturnValue("Product does not exist")

      handleResult({
        c,
        result,
        errorMap,
        successStatus: 200,
        moduleName: "products",
        errorTrans,
      })

      expect(errorTrans).toHaveBeenCalledOnce()
      expect(errorTrans).toHaveBeenCalledWith("products:errors.NOT_FOUND")

      expect(json).toHaveBeenCalledWith(
        expect.objectContaining({
          success: false,
          code: "NOT_FOUND",
          message: "Product does not exist",
        }),
        404
      )
    })

    it("falls back to the mapped response message when translation returns an empty value", () => {
      const result = fail({
        error: "CONFLICT",
        msg: "Resource already exists",
      })

      const errorTrans = vi.fn().mockReturnValue("")

      handleResult({
        c,
        result,
        errorMap,
        successStatus: 200,
        moduleName: "products",
        errorTrans,
      })

      expect(json).toHaveBeenCalledWith(
        expect.objectContaining({
          success: false,
          code: "CONFLICT",
          message: "Resource already exists",
        }),
        409
      )
    })

    it("calls onError with the error code", () => {
      const onError = vi.fn()
      const result = fail({
        error: "NOT_FOUND",
        msg: "Product was not found",
      })

      handleResult({
        c,
        result,
        errorMap,
        successStatus: 200,
        moduleName: "products",
        onError,
      })

      expect(onError).toHaveBeenCalledOnce()
      expect(onError).toHaveBeenCalledWith("NOT_FOUND")
    })

    it("does not call onSuccess on error", () => {
      const onSuccess = vi.fn()
      const result = fail({
        error: "NOT_FOUND",
        msg: "Product was not found",
      })

      handleResult({
        c,
        result,
        errorMap,
        successStatus: 200,
        moduleName: "products",
        onSuccess,
      })

      expect(onSuccess).not.toHaveBeenCalled()
    })

    it("logs an error request", () => {
      const result = fail({
        error: "NOT_FOUND",
        msg: "Product was not found",
        meta: { resource: "product" },
      })

      handleResult({
        c,
        result,
        errorMap,
        successStatus: 200,
        moduleName: "products",
      })

      expect(logHttpRequest).toHaveBeenCalledOnce()
      expect(logHttpRequest).toHaveBeenCalledWith({
        c,
        level: "info",
        error: "NOT_FOUND",
        msg: "Product was not found",
        meta: { resource: "product" },
      })
    })

    it("passes the error status code from the error map", () => {
      const result = fail({
        error: "CONFLICT",
        msg: "Conflict occurred",
      })

      handleResult({
        c,
        result,
        errorMap,
        successStatus: 201,
        moduleName: "products",
      })

      expect(json).toHaveBeenCalledWith(
        expect.objectContaining({
          success: false,
          code: "CONFLICT",
        }),
        409
      )
    })
  })
})

describe("mapErrorsToResponses", () => {
  it("maps an error to its HTTP response schema", () => {
    const errorMap = {
      NOT_FOUND: { statusCode: 404, responseMessage: "Resource not found" },
    }

    expect(mapErrorsToResponses(errorMap)).toEqual({
      404: {
        description: "Error",
        content: {
          "application/json": {
            schema: expect.anything(),
            example: { message: "Resource not found" },
          },
        },
      },
    })
  })

  it("maps multiple errors with different status codes", () => {
    const errorMap = {
      NOT_FOUND: { statusCode: 404, responseMessage: "Resource not found" },
      CONFLICT: { statusCode: 409, responseMessage: "Resource already exists" },
      BAD_REQUEST: { statusCode: 400, responseMessage: "Invalid request" },
    }

    expect(mapErrorsToResponses(errorMap)).toMatchObject({
      404: {
        description: "Error",
        content: {
          "application/json": { example: { message: "Resource not found" } },
        },
      },
      409: {
        description: "Error",
        content: {
          "application/json": {
            example: { message: "Resource already exists" },
          },
        },
      },
      400: {
        description: "Error",
        content: {
          "application/json": { example: { message: "Invalid request" } },
        },
      },
    })
  })

  it("creates only one response for errors sharing the same status code", () => {
    const errorMap = {
      PRODUCT_NOT_FOUND: {
        statusCode: 404,
        responseMessage: "Product not found",
      },
      CUSTOMER_NOT_FOUND: {
        statusCode: 404,
        responseMessage: "Customer not found",
      },
    }

    const responses = mapErrorsToResponses(errorMap)

    expect(Object.keys(responses)).toHaveLength(1)
    expect(responses[404]).toEqual({
      description: "Error",
      content: {
        "application/json": {
          schema: expect.anything(),
          example: { message: "Product not found" }, // takes the first mapped one
        },
      },
    })
  })

  it("returns an empty object for an empty error map", () => {
    expect(mapErrorsToResponses({})).toEqual({})
  })

  it("uses the first error message for duplicate status codes", () => {
    const errorMap = {
      FIRST: { statusCode: 400, responseMessage: "First error" },
      SECOND: { statusCode: 400, responseMessage: "Second error" },
    }

    const responses = mapErrorsToResponses(errorMap)

    expect(responses[400].content["application/json"].example).toEqual({
      message: "First error",
    })
  })
})

/**
 * A code the route's map cannot answer (#1473, #1474).
 *
 * The map is declared complete by a cast, so TypeScript cannot see the gap; without this guard the
 * response is a 500 whose body names a domain code, which is a contract that contradicts itself.
 */
describe("handleResult: an unmapped domain code", () => {
  const json = vi.fn()
  const c = {
    json,
    var: {},
    req: { path: "/api/inventory-adjustment/confirm/123", method: "POST", url: "http://localhost/x" },
  } as any
  // A map that answers one code and not another, which is what a route map looks like when the cast
  // hides the gap. Keyed by string so the "unmapped" call is an ordinary value, not a cast.
  const errorMap: Record<string, { statusCode: ClientErrorStatusCode; responseMessage: string }> = {
    NOT_FOUND: { statusCode: 404, responseMessage: "Resource not found" },
  }
  const unmapped = () =>
    fail({ error: "COST_REQUIRED", msg: "A line that adds stock needs a unit cost" })

  const originalEnv = process.env.NODE_ENV

  beforeEach(() => {
    vi.clearAllMocks()
    process.env.NODE_ENV = originalEnv
  })

  afterAll(() => {
    process.env.NODE_ENV = originalEnv
  })

  it("throws in a test build, naming the route, the module and the code", () => {
    process.env.NODE_ENV = "test"

    expect(() =>
      handleResult({ c, result: unmapped(), errorMap, successStatus: 200, moduleName: "inventory-adjustment" })
    ).toThrow(/COST_REQUIRED/)
    expect(() =>
      handleResult({ c, result: unmapped(), errorMap, successStatus: 200, moduleName: "inventory-adjustment" })
    ).toThrow(/POST \/api\/inventory-adjustment\/confirm\/123/)
    expect(() =>
      handleResult({ c, result: unmapped(), errorMap, successStatus: 200, moduleName: "inventory-adjustment" })
    ).toThrow(/inventory-adjustment/)
  })

  it("throws in a development build too", () => {
    process.env.NODE_ENV = "development"

    expect(() =>
      handleResult({ c, result: unmapped(), errorMap, successStatus: 200, moduleName: "inventory-adjustment" })
    ).toThrow(/Unmapped domain error code/)
  })

  it("does not throw in production: the guard must never fail a live request", () => {
    process.env.NODE_ENV = "production"

    handleResult({ c, result: unmapped(), errorMap, successStatus: 200, moduleName: "inventory-adjustment" })

    expect(json).toHaveBeenCalledWith(
      expect.objectContaining({ success: false, code: "COST_REQUIRED" }),
      500
    )
  })

  it("does not throw when the runtime sets no NODE_ENV at all", () => {
    delete process.env.NODE_ENV

    handleResult({ c, result: unmapped(), errorMap, successStatus: 200, moduleName: "inventory-adjustment" })

    expect(json).toHaveBeenCalledWith(
      expect.objectContaining({ success: false, code: "COST_REQUIRED" }),
      500
    )
  })

  it("leaves a mapped code alone", () => {
    process.env.NODE_ENV = "test"

    handleResult({
      c,
      result: fail({ error: "NOT_FOUND", msg: "missing" }),
      errorMap,
      successStatus: 200,
      moduleName: "inventory-adjustment",
    })

    expect(json).toHaveBeenCalledWith(
      expect.objectContaining({ success: false, code: "NOT_FOUND" }),
      404
    )
  })
})
