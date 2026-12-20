import { describe, expect, it } from "vitest"
import { resolveServeLocalEnv } from "./serve-local-env.js"

describe("resolveServeLocalEnv", () => {
  it("defaults to the test path, so the capture job is unchanged", () => {
    expect(resolveServeLocalEnv({})).toEqual({ mode: "test" })
    expect(
      resolveServeLocalEnv({
        DATABASE_URL:
          "postgres://postgres:postgres@db.localtest.me:5432/avuny_platform_qa",
      })
    ).toEqual({ mode: "test" })
  })

  it("only the exact opt-in value leaves the test path", () => {
    for (const value of ["", "0", "true", "yes"]) {
      expect(
        resolveServeLocalEnv({
          SERVE_LOCAL_USE_DATABASE_URL: value,
          DATABASE_URL:
            "postgres://postgres:postgres@db.localtest.me:5432/avuny_platform_qa",
        })
      ).toEqual({ mode: "test" })
    }
  })

  it("takes DATABASE_URL as given on the opt-in, whatever the database is named", () => {
    // The PGlite shim case from #1438: no "test"/"e2e" in the name, which is
    // exactly what loadTestEnv refuses.
    expect(
      resolveServeLocalEnv({
        SERVE_LOCAL_USE_DATABASE_URL: "1",
        DATABASE_URL:
          "postgres://postgres:postgres@db.localtest.me:5432/avuny_platform_qa",
      })
    ).toEqual({
      mode: "database-url",
      databaseUrl:
        "postgres://postgres:postgres@db.localtest.me:5432/avuny_platform_qa",
    })
  })

  it("refuses the opt-in without DATABASE_URL instead of falling back to the test database", () => {
    expect(() =>
      resolveServeLocalEnv({ SERVE_LOCAL_USE_DATABASE_URL: "1" })
    ).toThrow(/requires DATABASE_URL/)
    expect(() =>
      resolveServeLocalEnv({
        SERVE_LOCAL_USE_DATABASE_URL: "1",
        DATABASE_URL: "  ",
      })
    ).toThrow(/requires DATABASE_URL/)
  })

  it("refuses the opt-in with a DATABASE_URL that is not a URL", () => {
    expect(() =>
      resolveServeLocalEnv({
        SERVE_LOCAL_USE_DATABASE_URL: "1",
        DATABASE_URL: "not a url",
      })
    ).toThrow(/not a valid URL/)
  })
})
