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

  it("accepts every local host on the opt-in, with no second variable", () => {
    for (const host of [
      "localhost",
      "127.0.0.1",
      "[::1]",
      "db.localtest.me",
    ]) {
      const databaseUrl = `postgres://postgres:postgres@${host}:5432/avuny_platform_qa`
      expect(
        resolveServeLocalEnv({
          SERVE_LOCAL_USE_DATABASE_URL: "1",
          DATABASE_URL: databaseUrl,
        })
      ).toEqual({ mode: "database-url", databaseUrl })
    }
  })

  it("refuses a remote host on the opt-in, naming the host and the escape hatch", () => {
    // The #1914 typo case: a production string pasted (or left exported)
    // where the local one was meant. The error names the host it refused
    // and points at the second variable, and never echoes the credentials.
    let message = ""
    try {
      resolveServeLocalEnv({
        SERVE_LOCAL_USE_DATABASE_URL: "1",
        DATABASE_URL:
          "postgres://app:s3cret@ep-example.eu-central-1.aws.neon.tech:5432/avuny",
      })
    } catch (error) {
      message = error instanceof Error ? error.message : String(error)
    }
    expect(message).toMatch(/ep-example\.eu-central-1\.aws\.neon\.tech/)
    expect(message).toMatch(/SERVE_LOCAL_ALLOW_REMOTE_DATABASE=1/)
    expect(message).not.toContain("s3cret")
  })

  it("allows a remote host only with the second explicit variable", () => {
    const databaseUrl =
      "postgres://app:s3cret@ep-example.eu-central-1.aws.neon.tech:5432/avuny"
    expect(
      resolveServeLocalEnv({
        SERVE_LOCAL_USE_DATABASE_URL: "1",
        SERVE_LOCAL_ALLOW_REMOTE_DATABASE: "1",
        DATABASE_URL: databaseUrl,
      })
    ).toEqual({ mode: "database-url", databaseUrl })
    // Only the exact value counts, same as the opt-in itself: reaching
    // production takes two deliberate acts, not one pasted string plus a
    // stray truthy variable.
    for (const value of ["", "0", "true", "yes"]) {
      expect(() =>
        resolveServeLocalEnv({
          SERVE_LOCAL_USE_DATABASE_URL: "1",
          SERVE_LOCAL_ALLOW_REMOTE_DATABASE: value,
          DATABASE_URL: databaseUrl,
        })
      ).toThrow(/Refusing to serve against remote/)
    }
  })

  it("the remote guard never touches the default test path", () => {
    expect(
      resolveServeLocalEnv({
        DATABASE_URL:
          "postgres://app:s3cret@ep-example.eu-central-1.aws.neon.tech:5432/avuny",
      })
    ).toEqual({ mode: "test" })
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
