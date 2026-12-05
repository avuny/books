import { beforeAll, describe, expect, it } from "vitest"
import { parsePermissionKey, type ImportJobDto, type PermissionKey } from "@avuny/contracts"
import { organizationUserRoles, organizationUsers, rolePermissions, roles } from "@avuny/db"
import {
  createTestApp,
  createUser,
  createUserWithOrganization,
  expectFailure,
  expectOk,
  uniqueId,
  type TestApp,
} from "../../test-support/index.js"

// AC6: a user without `create:item` cannot create items through import even with `import:item`.
// The guard sits at job creation (`createJob` requires import:<entity> and create:<entity>, and
// update:<entity> for the update modes), so the refusal is DATA_EXCHANGE_FORBIDDEN on the job
// route, not a per-row failure. Members are inserted directly because the invitation flow needs
// email delivery; the permission checker reads the same tables either way.
describe("import permission guards (integration)", () => {
  let t: TestApp
  let db: typeof import("../../db.js").db

  beforeAll(async () => {
    t = await createTestApp()
    db = (await import("../../db.js")).db
  })

  /** A signed-in managed member whose only permissions are the given statements. */
  const member = async (orgId: string, statements: { key: PermissionKey }[]) => {
    const user = await createUser(t.app)
    const [m] = await db
      .insert(organizationUsers)
      .values({ orgId, userId: user.id, type: "managed", username: `m${uniqueId()}` })
      .returning()
    const [role] = await db
      .insert(roles)
      .values({ orgId, name: `Test ${uniqueId()}` })
      .returning()
    if (statements.length) {
      await db.insert(rolePermissions).values(
        statements.map((s) => ({
          roleId: role!.id,
          effect: "allow",
          ...parsePermissionKey(s.key),
        })) as never
      )
    }
    await db.insert(organizationUserRoles).values({ orgId, orgUserId: m!.id, roleId: role!.id })
    return user
  }

  it("refuses job creation without create:<entity>, and without update:<entity> for update modes (AC6)", async () => {
    const { org } = await createUserWithOrganization(t.app)
    const base = `/dataExchange/organizations/${org.id}/data-exchange/imports`
    const file = {
      fileName: "items.csv",
      fileSize: 12,
      fileSha256: "0".repeat(64),
      parseSettings: { format: "csv" },
    }

    // import:item alone: even CREATE_ONLY is refused, because creating items needs create:item.
    const importer = await member(org.id, [{ key: "import:item" as PermissionKey }])
    expectFailure(
      await importer.api.post(base, { json: { entity: "item", mode: "CREATE_ONLY", ...file } }),
      403,
      "DATA_EXCHANGE_FORBIDDEN"
    )

    // import:item + create:item: CREATE_ONLY passes, but UPSERT also needs update:item.
    const creator = await member(org.id, [
      { key: "import:item" as PermissionKey },
      { key: "create:item" as PermissionKey },
    ])
    const created = expectOk(
      await creator.api.post<ImportJobDto>(base, { json: { entity: "item", mode: "CREATE_ONLY", ...file } }),
      201
    )
    expect(created.entity).toBe("item")
    expectFailure(
      await creator.api.post(base, { json: { entity: "item", mode: "UPSERT", ...file } }),
      403,
      "DATA_EXCHANGE_FORBIDDEN"
    )

    // import + create + update: UPSERT passes.
    const updater = await member(org.id, [
      { key: "import:item" as PermissionKey },
      { key: "create:item" as PermissionKey },
      { key: "update:item" as PermissionKey },
    ])
    expectOk(
      await updater.api.post<ImportJobDto>(base, { json: { entity: "item", mode: "UPSERT", ...file } }),
      201
    )
  })
})
