import { describe, expect, it } from "vitest"
import { randomUUID } from "node:crypto"
import { Hono } from "hono"
import type { MiddlewareHandler } from "hono"
import type { User } from "@avuny/db"
import type {
  AssetHandoverDto,
  AssetHandoverOffsetListResponse,
  ChecklistInstanceDto,
  ChecklistInstanceItemDto,
  ChecklistInstanceItemOffsetListResponse,
  ChecklistInstanceOffsetListResponse,
  ChecklistTemplateDto,
  ChecklistTemplateItemDto,
  ChecklistTemplateItemOffsetListResponse,
  ChecklistTemplateOffsetListResponse,
  FinalSettlementDto,
  FinalSettlementLineDto,
  FinalSettlementLineOffsetListResponse,
  FinalSettlementOffsetListResponse,
  MyChecklistTasksResponse,
} from "@avuny/contracts/onboarding"
import { OnboardingErrorCode } from "@avuny/contracts/onboarding"
import { createOnboardingRoutes } from "./hono-routes/index.js"
import { createChecklistTemplateService } from "./checklist-template.service.js"
import { createChecklistInstanceService } from "./checklist-instance.service.js"
import { createFinalSettlementService } from "./final-settlement.service.js"
import {
  createFakeOnboardingDeps,
  makeAssetHandoverRow,
  makeChecklistInstanceItemRow,
  makeChecklistInstanceRow,
  makeChecklistTemplateItemRow,
  makeChecklistTemplateRow,
  makeFinalSettlementLineRow,
  makeFinalSettlementRow,
  type FakeOnboardingDeps,
} from "./testing.js"
import {
  ApiClient,
  expectFailure,
  expectOk,
  type ApiResponse,
} from "../../test-support/api-client.js"

/**
 * Route integration test (HR 09, #473). Unlike the recruitment int test,
 * which runs the real app against the test database, this test mounts
 * `createOnboardingRoutes` on a bare Hono app with services built on the
 * S1 fakes (testing.ts): the fake repositories, permission checker, module
 * gate, employee/source ports and clock. The shape follows the recruitment
 * int test — authentication / authorization / entitlement describes, then
 * one describe per resource, `expectOk` / `expectFailure` assertions and
 * the same ApiClient harness — but every arrange step is in-memory, so no
 * test database is needed and the permission / scope / module states are
 * directly controllable (including the settlement-amounts masking the
 * real-DB test cannot observe through the owner).
 *
 * Mount point mirrors production (routes.ts: basePath /api +
 * app.route("/onboarding", onboardingRoutes)): the router is mounted at
 * /api/onboarding and the ApiClient prepends /api.
 *
 * Seeded rows always carry real UUID ids: the fake repositories generate
 * sequential ids on insert (template-2, instance-2, ...), and the route
 * param schemas require UUIDs, so a flow test never chains an
 * insert-generated id into a path param — creates are asserted on their
 * own 201, and get/update/delete/action tests seed their rows.
 */

const ZERO_ORG = "00000000-0000-0000-0000-000000000000"

/** The stub auth: the Bearer token IS the user id; no token is a 401. */
const stubRequireAuth: MiddlewareHandler = async (c, next) => {
  const header = c.req.header("authorization")
  const token =
    header?.startsWith("Bearer ") ? header.slice("Bearer ".length) : undefined
  if (!token) {
    return c.json(
      {
        success: false,
        code: "UNAUTHORIZED",
        message: "Unauthorized",
        type: "domain",
      },
      401
    )
  }
  c.set("user", { id: token } as User)
  await next()
}

interface Harness {
  api: ApiClient
  anonymous: ApiClient
  fake: FakeOnboardingDeps
  orgId: string
  actorId: string
}

function buildHarness(
  initial: Parameters<typeof createFakeOnboardingDeps>[0] = {},
  actorId: string = randomUUID()
): Harness {
  const fake = createFakeOnboardingDeps(initial)
  fake.permissions.setAllow(true)
  const app = new Hono()
  app.route(
    "/api/onboarding",
    createOnboardingRoutes({
      templates: createChecklistTemplateService(fake.deps),
      instances: createChecklistInstanceService(fake.deps),
      settlements: createFinalSettlementService(fake.deps),
      requireAuth: stubRequireAuth,
    })
  )
  const orgId = randomUUID()
  return {
    api: ApiClient.create(app).withToken(actorId),
    anonymous: ApiClient.create(app),
    fake,
    orgId,
    actorId,
  }
}

/** 204 carries no body, so expectOk (which needs a success envelope) cannot assert it. */
function expectNoContent(res: ApiResponse<unknown>): void {
  if (res.status !== 204 || res.body !== undefined) {
    throw new Error(
      `Expected 204 with an empty body, got ${res.status} ${JSON.stringify(res.body)}`
    )
  }
}

function templatesBase(orgId: string): string {
  return `/onboarding/organizations/${orgId}/hr/checklists/templates`
}
function templateBase(orgId: string, templateId: string): string {
  return `${templatesBase(orgId)}/${templateId}`
}
function templateItemsBase(orgId: string, templateId: string): string {
  return `${templateBase(orgId, templateId)}/items`
}
function templateItemBase(
  orgId: string,
  templateId: string,
  itemId: string
): string {
  return `${templateItemsBase(orgId, templateId)}/${itemId}`
}
function instancesBase(orgId: string): string {
  return `/onboarding/organizations/${orgId}/hr/checklists`
}
function instanceBase(orgId: string, instanceId: string): string {
  return `${instancesBase(orgId)}/${instanceId}`
}
function instanceItemsBase(orgId: string, instanceId: string): string {
  return `${instanceBase(orgId, instanceId)}/items`
}
function instanceItemBase(
  orgId: string,
  instanceId: string,
  itemId: string
): string {
  return `${instanceItemsBase(orgId, instanceId)}/${itemId}`
}
function handoversBase(orgId: string, instanceId: string): string {
  return `${instanceBase(orgId, instanceId)}/handovers`
}
function handoverBase(
  orgId: string,
  instanceId: string,
  handoverId: string
): string {
  return `${handoversBase(orgId, instanceId)}/${handoverId}`
}
function settlementsBase(orgId: string): string {
  return `/onboarding/organizations/${orgId}/hr/settlements`
}
function settlementBase(orgId: string, settlementId: string): string {
  return `${settlementsBase(orgId)}/${settlementId}`
}
function settlementLinesBase(orgId: string, settlementId: string): string {
  return `${settlementBase(orgId, settlementId)}/lines`
}
function settlementLineBase(
  orgId: string,
  settlementId: string,
  lineId: string
): string {
  return `${settlementLinesBase(orgId, settlementId)}/${lineId}`
}

describe("onboarding routes (integration)", { timeout: 120_000 }, () => {
  /* ------------------------------------------------------------- Authentication */
  describe("authentication", () => {
    it("rejects every onboarding route without a token", async () => {
      const t = buildHarness()
      const templates = templatesBase(ZERO_ORG)
      const instances = instancesBase(ZERO_ORG)
      const settlements = settlementsBase(ZERO_ORG)
      const id = randomUUID()
      const templateItems = `${templates}/${id}/items`
      const instanceItems = `${instances}/${id}/items`
      const handovers = `${instances}/${id}/handovers`
      const lines = `${settlements}/${id}/lines`

      expectFailure(await t.anonymous.get(templates), 401)
      expectFailure(await t.anonymous.post(templates, { json: {} }), 401)
      expectFailure(await t.anonymous.get(`${templates}/${id}`), 401)
      expectFailure(
        await t.anonymous.patch(`${templates}/${id}`, { json: {} }),
        401
      )
      expectFailure(await t.anonymous.delete(`${templates}/${id}`), 401)
      expectFailure(await t.anonymous.post(templateItems, { json: {} }), 401)
      expectFailure(await t.anonymous.get(templateItems), 401)
      expectFailure(await t.anonymous.get(`${templateItems}/${id}`), 401)
      expectFailure(
        await t.anonymous.patch(`${templateItems}/${id}`, { json: {} }),
        401
      )
      expectFailure(await t.anonymous.delete(`${templateItems}/${id}`), 401)

      expectFailure(await t.anonymous.get(instances), 401)
      expectFailure(await t.anonymous.post(instances, { json: {} }), 401)
      expectFailure(await t.anonymous.get(`${instances}/my-tasks`), 401)
      expectFailure(await t.anonymous.get(`${instances}/${id}`), 401)
      expectFailure(
        await t.anonymous.patch(`${instances}/${id}`, { json: {} }),
        401
      )
      expectFailure(await t.anonymous.delete(`${instances}/${id}`), 401)
      expectFailure(await t.anonymous.post(`${instances}/${id}/cancel`), 401)
      expectFailure(await t.anonymous.get(instanceItems), 401)
      expectFailure(await t.anonymous.get(`${instanceItems}/${id}`), 401)
      expectFailure(
        await t.anonymous.post(`${instanceItems}/${id}/complete`, { json: {} }),
        401
      )
      expectFailure(
        await t.anonymous.post(`${instanceItems}/${id}/skip`, { json: {} }),
        401
      )
      expectFailure(
        await t.anonymous.post(`${instanceItems}/${id}/reopen`),
        401
      )
      expectFailure(await t.anonymous.post(handovers, { json: {} }), 401)
      expectFailure(await t.anonymous.get(handovers), 401)
      expectFailure(await t.anonymous.get(`${handovers}/${id}`), 401)
      expectFailure(
        await t.anonymous.post(`${handovers}/${id}/complete`, { json: {} }),
        401
      )

      expectFailure(await t.anonymous.get(settlements), 401)
      expectFailure(await t.anonymous.post(settlements, { json: {} }), 401)
      expectFailure(await t.anonymous.get(`${settlements}/${id}`), 401)
      expectFailure(await t.anonymous.delete(`${settlements}/${id}`), 401)
      expectFailure(
        await t.anonymous.post(`${settlements}/${id}/review`),
        401
      )
      expectFailure(
        await t.anonymous.post(`${settlements}/${id}/approve`, { json: {} }),
        401
      )
      expectFailure(await t.anonymous.post(`${settlements}/${id}/post`), 401)
      expectFailure(await t.anonymous.post(lines, { json: {} }), 401)
      expectFailure(await t.anonymous.get(lines), 401)
      expectFailure(await t.anonymous.get(`${lines}/${id}`), 401)
      expectFailure(
        await t.anonymous.patch(`${lines}/${id}`, { json: {} }),
        401
      )
      expectFailure(await t.anonymous.delete(`${lines}/${id}`), 401)
    })
  })

  /* -------------------------------------------------------------- Authorization */
  describe("authorization", () => {
    it("rejects reads and writes without the grant, permission before the module gate", async () => {
      const t = buildHarness()
      t.fake.permissions.setAllow(false)
      t.fake.modules.setState("hr_onboarding", "disabled")

      // Permission is checked before the module gate: the denial is
      // ROLE_PERMISSION_DENIED even while the module is disabled.
      expectFailure(
        await t.api.get(templatesBase(t.orgId)),
        403,
        "ROLE_PERMISSION_DENIED"
      )
      expectFailure(
        await t.api.post(templatesBase(t.orgId), {
          json: { type: "ONBOARDING", nameEn: "X", nameAr: "س" },
        }),
        403,
        "ROLE_PERMISSION_DENIED"
      )
      expectFailure(
        await t.api.get(instancesBase(t.orgId)),
        403,
        "ROLE_PERMISSION_DENIED"
      )
      expectFailure(
        await t.api.post(settlementsBase(t.orgId), {
          json: { employeeId: randomUUID() },
        }),
        403,
        "ROLE_PERMISSION_DENIED"
      )
    })
  })

  /* ----------------------------------------------------------------- Entitlement */
  describe("entitlement", () => {
    it("blocks writes while hr_onboarding is disabled but leaves reads open", async () => {
      const t = buildHarness()
      t.fake.modules.setState("hr_onboarding", "disabled")

      expectFailure(
        await t.api.post(templatesBase(t.orgId), {
          json: { type: "ONBOARDING", nameEn: "New joiner", nameAr: "موظف جديد" },
        }),
        403,
        OnboardingErrorCode.HR_ONBOARDING_MODULE_DISABLED
      )
      expectFailure(
        await t.api.post(instancesBase(t.orgId), {
          json: { templateId: randomUUID(), employeeId: randomUUID() },
        }),
        403,
        OnboardingErrorCode.HR_ONBOARDING_MODULE_DISABLED
      )
      expectFailure(
        await t.api.post(settlementsBase(t.orgId), {
          json: { employeeId: randomUUID() },
        }),
        403,
        OnboardingErrorCode.HR_ONBOARDING_MODULE_DISABLED
      )

      const templates = await expectOk(
        await t.api.get<ChecklistTemplateOffsetListResponse>(
          templatesBase(t.orgId)
        ),
        200
      )
      expect(templates).toMatchObject({ total: 0, items: [] })
      const instances = await expectOk(
        await t.api.get<ChecklistInstanceOffsetListResponse>(
          instancesBase(t.orgId)
        ),
        200
      )
      expect(instances).toMatchObject({ total: 0, items: [] })
    })
  })

  /* ------------------------------------------------------------------ Templates */
  describe("checklist templates", () => {
    it("creates a template and refuses an empty body with 422", async () => {
      const t = buildHarness()

      const created = await expectOk(
        await t.api.post<ChecklistTemplateDto>(templatesBase(t.orgId), {
          json: {
            type: "ONBOARDING",
            nameEn: "New joiner checklist",
            nameAr: "قائمة مهام الموظف الجديد",
          },
        }),
        201
      )
      expect(created).toMatchObject({
        type: "ONBOARDING",
        nameEn: "New joiner checklist",
        isActive: true,
        itemCount: 0,
      })

      expectFailure(
        await t.api.post(templatesBase(t.orgId), { json: {} }),
        422
      )
    })

    it("accepts a template name at the 150-character limit and refuses 151 (#1370)", async () => {
      const t = buildHarness()
      const nameEn = "N".repeat(150)
      const nameAr = "ق".repeat(150)

      const created = await expectOk(
        await t.api.post<ChecklistTemplateDto>(templatesBase(t.orgId), {
          json: { type: "ONBOARDING", nameEn, nameAr },
        }),
        201
      )
      expect(created.nameEn).toBe(nameEn)
      expect(created.nameAr).toBe(nameAr)

      expectFailure(
        await t.api.post(templatesBase(t.orgId), {
          json: {
            type: "ONBOARDING",
            nameEn: "N".repeat(151),
            nameAr: "ق".repeat(151),
          },
        }),
        422
      )
    })

    it("lists, gets and updates a seeded template, and 404s an unknown one", async () => {
      const templateId = randomUUID()
      const t = buildHarness({
        templates: [
          makeChecklistTemplateRow({
            id: templateId,
            orgId: "org-1",
            nameEn: "Seeded template",
          }),
        ],
      })
      // The harness org is fresh; re-point the seeded row at it.
      t.fake.templateRepository.rows.get(templateId)!.orgId = t.orgId

      const list = await expectOk(
        await t.api.get<ChecklistTemplateOffsetListResponse>(
          templatesBase(t.orgId)
        ),
        200
      )
      expect(list.total).toBe(1)
      expect(list.items[0]).toMatchObject({ id: templateId, itemCount: 0 })

      const fetched = await expectOk(
        await t.api.get<ChecklistTemplateDto>(templateBase(t.orgId, templateId)),
        200
      )
      expect(fetched.nameEn).toBe("Seeded template")

      const updated = await expectOk(
        await t.api.patch<ChecklistTemplateDto>(
          templateBase(t.orgId, templateId),
          { json: { nameEn: "Renamed template" } }
        ),
        200
      )
      expect(updated.nameEn).toBe("Renamed template")

      await expectFailure(
        await t.api.get(templateBase(t.orgId, randomUUID())),
        404,
        OnboardingErrorCode.HR_CHECKLIST_TEMPLATE_NOT_FOUND
      )
    })

    it("deletes a template with 204, then it is gone", async () => {
      const templateId = randomUUID()
      const t = buildHarness({
        templates: [
          makeChecklistTemplateRow({ id: templateId, orgId: "org-1" }),
        ],
      })
      t.fake.templateRepository.rows.get(templateId)!.orgId = t.orgId

      expectNoContent(
        await t.api.delete(templateBase(t.orgId, templateId))
      )
      await expectFailure(
        await t.api.get(templateBase(t.orgId, templateId)),
        404,
        OnboardingErrorCode.HR_CHECKLIST_TEMPLATE_NOT_FOUND
      )
    })

    it("refuses to delete a template with instances", async () => {
      const templateId = randomUUID()
      const t = buildHarness({
        templates: [
          makeChecklistTemplateRow({ id: templateId, orgId: "org-1" }),
        ],
        instances: [
          makeChecklistInstanceRow({
            id: randomUUID(),
            orgId: "org-1",
            templateId,
          }),
        ],
      })
      t.fake.templateRepository.rows.get(templateId)!.orgId = t.orgId
      for (const row of t.fake.instanceRepository.rows.values())
        row.orgId = t.orgId

      await expectFailure(
        await t.api.delete(templateBase(t.orgId, templateId)),
        409,
        OnboardingErrorCode.HR_CHECKLIST_TEMPLATE_REFERENCED
      )
    })
  })

  /* ------------------------------------------------------------ Template items */
  describe("checklist template items", () => {
    it("creates, lists, gets, updates and deletes items under a template", async () => {
      const templateId = randomUUID()
      const itemId = randomUUID()
      const t = buildHarness({
        templates: [
          makeChecklistTemplateRow({ id: templateId, orgId: "org-1" }),
        ],
        templateItems: [
          makeChecklistTemplateItemRow({
            id: itemId,
            orgId: "org-1",
            templateId,
            titleEn: "Seeded item",
          }),
        ],
      })
      t.fake.templateRepository.rows.get(templateId)!.orgId = t.orgId
      t.fake.templateItemRepository.rows.get(itemId)!.orgId = t.orgId

      const created = await expectOk(
        await t.api.post<ChecklistTemplateItemDto>(
          templateItemsBase(t.orgId, templateId),
          {
            json: {
              titleEn: "Sign the contract",
              titleAr: "توقيع العقد",
              ownerRole: "HR",
              dueOffsetDays: 0,
            },
          }
        ),
        201
      )
      expect(created).toMatchObject({
        templateId,
        titleEn: "Sign the contract",
        isRequired: true,
      })

      const list = await expectOk(
        await t.api.get<ChecklistTemplateItemOffsetListResponse>(
          templateItemsBase(t.orgId, templateId)
        ),
        200
      )
      expect(list.total).toBe(2)

      const fetched = await expectOk(
        await t.api.get<ChecklistTemplateItemDto>(
          templateItemBase(t.orgId, templateId, itemId)
        ),
        200
      )
      expect(fetched.titleEn).toBe("Seeded item")

      const updated = await expectOk(
        await t.api.patch<ChecklistTemplateItemDto>(
          templateItemBase(t.orgId, templateId, itemId),
          { json: { titleEn: "Renamed item" } }
        ),
        200
      )
      expect(updated.titleEn).toBe("Renamed item")

      expectNoContent(
        await t.api.delete(templateItemBase(t.orgId, templateId, itemId))
      )
      await expectFailure(
        await t.api.get(templateItemBase(t.orgId, templateId, itemId)),
        404,
        OnboardingErrorCode.HR_CHECKLIST_TEMPLATE_ITEM_NOT_FOUND
      )
    })

    it("404s an unknown template and an unknown item", async () => {
      const t = buildHarness()
      const templateId = randomUUID()
      await expectFailure(
        await t.api.get(templateItemsBase(t.orgId, templateId)),
        404,
        OnboardingErrorCode.HR_CHECKLIST_TEMPLATE_NOT_FOUND
      )
      await expectFailure(
        await t.api.post(templateItemsBase(t.orgId, templateId), {
          json: {
            titleEn: "X",
            titleAr: "س",
            ownerRole: "HR",
            dueOffsetDays: 0,
          },
        }),
        404,
        OnboardingErrorCode.HR_CHECKLIST_TEMPLATE_NOT_FOUND
      )
      const seeded = buildHarness({
        templates: [
          makeChecklistTemplateRow({ id: templateId, orgId: "org-1" }),
        ],
      })
      seeded.fake.templateRepository.rows.get(templateId)!.orgId =
        seeded.orgId
      await expectFailure(
        await seeded.api.get(
          templateItemBase(seeded.orgId, templateId, randomUUID())
        ),
        404,
        OnboardingErrorCode.HR_CHECKLIST_TEMPLATE_ITEM_NOT_FOUND
      )
    })
  })

  /* ------------------------------------------------------------------ Instances */
  describe("checklist instances", () => {
    function seedTemplateWithItems() {
      const templateId = randomUUID()
      const t = buildHarness({
        templates: [
          makeChecklistTemplateRow({ id: templateId, orgId: "org-1" }),
        ],
        templateItems: [
          makeChecklistTemplateItemRow({
            id: randomUUID(),
            orgId: "org-1",
            templateId,
            dueOffsetDays: 0,
            sortOrder: 0,
          }),
          makeChecklistTemplateItemRow({
            id: randomUUID(),
            orgId: "org-1",
            templateId,
            dueOffsetDays: 7,
            sortOrder: 1,
          }),
        ],
      })
      t.fake.templateRepository.rows.get(templateId)!.orgId = t.orgId
      for (const row of t.fake.templateItemRepository.rows.values())
        row.orgId = t.orgId
      return { t, templateId }
    }

    it("creates an instance snapshotting the template items", async () => {
      const employeeId = randomUUID()
      const { t, templateId } = seedTemplateWithItems()
      const orgId = t.orgId
      t.fake.employee.addEmployee({
        id: employeeId,
        orgId,
        status: "ACTIVE",
        userId: null,
        firstNameEn: "E2E",
        lastNameEn: "Employee",
      })

      const created = await expectOk(
        await t.api.post<ChecklistInstanceDto>(instancesBase(orgId), {
          json: {
            templateId,
            employeeId,
            startDate: "2026-01-01",
          },
        }),
        201
      )
      expect(created).toMatchObject({
        templateId,
        employeeId,
        // The DTO carries the display name (fix round 5): the web
        // renders it instead of joining from a roster page.
        employeeName: "E2E Employee",
        type: "ONBOARDING",
        status: "NOT_STARTED",
        startDate: "2026-01-01",
        // dueDate defaults to startDate + the largest item due offset (7).
        dueDate: "2026-01-08",
        totalItems: 2,
        completedItems: 0,
      })
    })

    it("refuses a duplicate open instance, an unknown template and an unknown employee", async () => {
      const employeeId = randomUUID()
      const { t, templateId } = seedTemplateWithItems()
      const orgId = t.orgId
      t.fake.employee.addEmployee({
        id: employeeId,
        orgId,
        status: "ACTIVE",
        userId: null,
      })
      const openInstanceId = randomUUID()
      t.fake.instanceRepository.rows.set(
        openInstanceId,
        makeChecklistInstanceRow({
          id: openInstanceId,
          orgId,
          templateId,
          employeeId,
          status: "IN_PROGRESS",
        })
      )

      await expectFailure(
        await t.api.post(instancesBase(orgId), {
          json: { templateId, employeeId },
        }),
        409,
        OnboardingErrorCode.HR_CHECKLIST_INSTANCE_DUPLICATE
      )
      await expectFailure(
        await t.api.post(instancesBase(orgId), {
          json: { templateId: randomUUID(), employeeId },
        }),
        404,
        OnboardingErrorCode.HR_CHECKLIST_TEMPLATE_NOT_FOUND
      )
      await expectFailure(
        await t.api.post(instancesBase(orgId), {
          json: { templateId, employeeId: randomUUID() },
        }),
        404,
        OnboardingErrorCode.HR_CHECKLIST_INSTANCE_EMPLOYEE_NOT_FOUND
      )
    })

    it("refuses to start an instance for a terminated employee or an inactive template", async () => {
      const { t, templateId } = seedTemplateWithItems()
      const orgId = t.orgId
      const terminatedId = randomUUID()
      const activeId = randomUUID()
      t.fake.employee.addEmployee({
        id: terminatedId,
        orgId,
        status: "TERMINATED",
        userId: null,
      })
      t.fake.employee.addEmployee({
        id: activeId,
        orgId,
        status: "ACTIVE",
        userId: null,
      })

      await expectFailure(
        await t.api.post(instancesBase(orgId), {
          json: { templateId, employeeId: terminatedId },
        }),
        409,
        OnboardingErrorCode.HR_CHECKLIST_INSTANCE_INVALID_STATE
      )

      t.fake.templateRepository.rows.get(templateId)!.isActive = false
      await expectFailure(
        await t.api.post(instancesBase(orgId), {
          json: { templateId, employeeId: activeId },
        }),
        409,
        OnboardingErrorCode.HR_CHECKLIST_INSTANCE_INVALID_STATE
      )
    })

    it("refuses a status PATCH with 409 and updates dueDate and notes", async () => {
      const instanceId = randomUUID()
      const templateId = randomUUID()
      const t = buildHarness({
        templates: [
          makeChecklistTemplateRow({ id: templateId, orgId: "org-1" }),
        ],
        instances: [
          makeChecklistInstanceRow({
            id: instanceId,
            orgId: "org-1",
            templateId,
            startDate: "2026-01-01",
            dueDate: "2026-01-08",
          }),
        ],
      })
      t.fake.templateRepository.rows.get(templateId)!.orgId = t.orgId
      t.fake.instanceRepository.rows.get(instanceId)!.orgId = t.orgId

      await expectFailure(
        await t.api.patch(instanceBase(t.orgId, instanceId), {
          json: { status: "COMPLETED" },
        }),
        409,
        OnboardingErrorCode.HR_CHECKLIST_INSTANCE_INVALID_STATE
      )

      const updated = await expectOk(
        await t.api.patch<ChecklistInstanceDto>(
          instanceBase(t.orgId, instanceId),
          { json: { dueDate: "2026-02-01", notes: "Delayed start" } }
        ),
        200
      )
      expect(updated).toMatchObject({
        dueDate: "2026-02-01",
        notes: "Delayed start",
      })

      await expectFailure(
        await t.api.get(instanceBase(t.orgId, randomUUID())),
        404,
        OnboardingErrorCode.HR_CHECKLIST_INSTANCE_NOT_FOUND
      )
    })

    it("cancels an open instance and refuses to cancel a completed one", async () => {
      const openId = randomUUID()
      const doneId = randomUUID()
      const templateId = randomUUID()
      const t = buildHarness({
        templates: [
          makeChecklistTemplateRow({ id: templateId, orgId: "org-1" }),
        ],
        instances: [
          makeChecklistInstanceRow({
            id: openId,
            orgId: "org-1",
            templateId,
            status: "NOT_STARTED",
          }),
          makeChecklistInstanceRow({
            id: doneId,
            orgId: "org-1",
            templateId,
            status: "COMPLETED",
          }),
        ],
      })
      t.fake.templateRepository.rows.get(templateId)!.orgId = t.orgId
      for (const row of t.fake.instanceRepository.rows.values())
        row.orgId = t.orgId

      const cancelled = await expectOk(
        await t.api.post<ChecklistInstanceDto>(
          `${instanceBase(t.orgId, openId)}/cancel`
        ),
        200
      )
      expect(cancelled.status).toBe("CANCELLED")

      await expectFailure(
        await t.api.post(`${instanceBase(t.orgId, doneId)}/cancel`),
        409,
        OnboardingErrorCode.HR_CHECKLIST_INSTANCE_INVALID_STATE
      )
    })

    it("deletes an instance with 204", async () => {
      const instanceId = randomUUID()
      const templateId = randomUUID()
      const t = buildHarness({
        templates: [
          makeChecklistTemplateRow({ id: templateId, orgId: "org-1" }),
        ],
        instances: [
          makeChecklistInstanceRow({
            id: instanceId,
            orgId: "org-1",
            templateId,
          }),
        ],
      })
      t.fake.templateRepository.rows.get(templateId)!.orgId = t.orgId
      t.fake.instanceRepository.rows.get(instanceId)!.orgId = t.orgId

      expectNoContent(await t.api.delete(instanceBase(t.orgId, instanceId)))
      await expectFailure(
        await t.api.get(instanceBase(t.orgId, instanceId)),
        404,
        OnboardingErrorCode.HR_CHECKLIST_INSTANCE_NOT_FOUND
      )
    })
  })

  /* ------------------------------------------------------------------ My tasks */
  describe("my checklist tasks", () => {
    it("returns the caller's own tasks — and proves my-tasks is not captured as an instanceId", async () => {
      const instanceId = randomUUID()
      const templateId = randomUUID()
      const employeeId = randomUUID()
      const itemId = randomUUID()
      const otherItemId = randomUUID()
      const t = buildHarness({
        templates: [
          makeChecklistTemplateRow({ id: templateId, orgId: "org-1" }),
        ],
        instances: [
          makeChecklistInstanceRow({
            id: instanceId,
            orgId: "org-1",
            templateId,
            employeeId,
            status: "IN_PROGRESS",
          }),
        ],
        instanceItems: [
          makeChecklistInstanceItemRow({
            id: itemId,
            orgId: "org-1",
            instanceId,
            ownerRole: "EMPLOYEE",
            status: "PENDING",
          }),
          makeChecklistInstanceItemRow({
            id: otherItemId,
            orgId: "org-1",
            instanceId,
            ownerRole: "HR",
            assigneeUserId: randomUUID(),
            status: "PENDING",
          }),
        ],
      })
      t.fake.templateRepository.rows.get(templateId)!.orgId = t.orgId
      t.fake.instanceRepository.rows.get(instanceId)!.orgId = t.orgId
      for (const row of t.fake.instanceItemRepository.rows.values())
        row.orgId = t.orgId
      t.fake.employee.addEmployee({
        id: employeeId,
        orgId: t.orgId,
        status: "ACTIVE",
        userId: t.actorId,
      })
      // The live resolver (#464) supplies the linked employee id; a
      // present resolver is authoritative, with no user-id fallback.
      t.fake.scope.employeeId = employeeId

      // If my-tasks were registered after /{instanceId}, "my-tasks" would
      // be captured as an instanceId and fail uuid validation (422).
      const mine = await expectOk(
        await t.api.get<MyChecklistTasksResponse>(
          `${instancesBase(t.orgId)}/my-tasks`
        ),
        200
      )
      expect(mine.total).toBe(1)
      expect(mine.items[0]).toMatchObject({
        id: itemId,
        instanceId,
        employeeId,
        status: "PENDING",
      })
    })

    it("a denied own scope sees nothing, even with a linked employee row (#464)", async () => {
      const instanceId = randomUUID()
      const templateId = randomUUID()
      const employeeId = randomUUID()
      const settlementId = randomUUID()
      const t = buildHarness({
        templates: [
          makeChecklistTemplateRow({ id: templateId, orgId: "org-1" }),
        ],
        instances: [
          makeChecklistInstanceRow({
            id: instanceId,
            orgId: "org-1",
            templateId,
            employeeId,
            status: "IN_PROGRESS",
            createdBy: "user-1",
          }),
        ],
        instanceItems: [
          makeChecklistInstanceItemRow({
            id: randomUUID(),
            orgId: "org-1",
            instanceId,
            ownerRole: "EMPLOYEE",
            status: "PENDING",
          }),
        ],
        settlements: [
          makeFinalSettlementRow({
            id: settlementId,
            orgId: "org-1",
            employeeId,
            createdBy: "user-1",
          }),
        ],
      })
      t.fake.templateRepository.rows.get(templateId)!.orgId = t.orgId
      t.fake.instanceRepository.rows.get(instanceId)!.orgId = t.orgId
      for (const row of t.fake.instanceItemRepository.rows.values())
        row.orgId = t.orgId
      t.fake.settlementRepository.rows.get(settlementId)!.orgId = t.orgId
      // The actor IS linked to the employee row, but an explicit deny
      // of scope_own makes the live resolver suppress it (#464):
      // employeeId null must not fall back to findEmployeeByUserId.
      t.fake.employee.addEmployee({
        id: employeeId,
        orgId: t.orgId,
        status: "ACTIVE",
        userId: t.actorId,
      })
      t.fake.scope.scope = "own"
      t.fake.scope.employeeId = null
      t.fake.scope.userIds = []

      const instances = await expectOk(
        await t.api.get<ChecklistInstanceOffsetListResponse>(
          instancesBase(t.orgId)
        ),
        200
      )
      expect(instances).toMatchObject({ total: 0, items: [] })
      await expectFailure(
        await t.api.get(instanceBase(t.orgId, instanceId)),
        404,
        OnboardingErrorCode.HR_CHECKLIST_INSTANCE_NOT_FOUND
      )
      const settlements = await expectOk(
        await t.api.get<FinalSettlementOffsetListResponse>(
          settlementsBase(t.orgId)
        ),
        200
      )
      expect(settlements).toMatchObject({ total: 0, items: [] })
      await expectFailure(
        await t.api.get(settlementBase(t.orgId, settlementId)),
        404,
        OnboardingErrorCode.HR_FINAL_SETTLEMENT_NOT_FOUND
      )
      const mine = await expectOk(
        await t.api.get<MyChecklistTasksResponse>(
          `${instancesBase(t.orgId)}/my-tasks`
        ),
        200
      )
      expect(mine).toMatchObject({ total: 0, items: [] })
    })
  })

  /* ------------------------------------------------------------ Instance items */
  describe("checklist instance items", () => {
    function seedInstanceWithItems(
      itemOverrides: Record<string, unknown>[] = [{}],
      instanceStatus = "NOT_STARTED"
    ) {
      const instanceId = randomUUID()
      const templateId = randomUUID()
      const items = itemOverrides.map((o, i) =>
        makeChecklistInstanceItemRow({
          id: randomUUID(),
          orgId: "org-1",
          instanceId,
          sortOrder: i,
          ...o,
        })
      )
      const t = buildHarness({
        templates: [
          makeChecklistTemplateRow({ id: templateId, orgId: "org-1" }),
        ],
        instances: [
          makeChecklistInstanceRow({
            id: instanceId,
            orgId: "org-1",
            templateId,
            status: instanceStatus,
          }),
        ],
        instanceItems: items,
      })
      t.fake.templateRepository.rows.get(templateId)!.orgId = t.orgId
      t.fake.instanceRepository.rows.get(instanceId)!.orgId = t.orgId
      for (const row of t.fake.instanceItemRepository.rows.values())
        row.orgId = t.orgId
      return { t, instanceId, items }
    }

    it("lists and gets items, and completing the last one finishes the instance", async () => {
      const { t, instanceId, items } = seedInstanceWithItems()
      const itemId = items[0]!.id

      // Name the instance's employee ("employee-1" by default) so the
      // GET resolves employeeName — the e2e details heading reads it.
      t.fake.employee.addEmployee({
        id: "employee-1",
        orgId: t.orgId,
        status: "ACTIVE",
        userId: null,
        firstNameEn: "E2E",
        lastNameEn: "Employee",
      })

      const list = await expectOk(
        await t.api.get<ChecklistInstanceItemOffsetListResponse>(
          instanceItemsBase(t.orgId, instanceId)
        ),
        200
      )
      expect(list.total).toBe(1)

      const completed = await expectOk(
        await t.api.post<ChecklistInstanceItemDto>(
          `${instanceItemBase(t.orgId, instanceId, itemId)}/complete`,
          { json: { note: "Signed" } }
        ),
        200
      )
      expect(completed).toMatchObject({
        status: "COMPLETED",
        completedBy: t.actorId,
        note: "Signed",
      })

      const instance = await expectOk(
        await t.api.get<ChecklistInstanceDto>(instanceBase(t.orgId, instanceId)),
        200
      )
      expect(instance).toMatchObject({
        status: "COMPLETED",
        completedBy: t.actorId,
        completedAt: "2026-01-01",
        employeeName: "E2E Employee",
      })

      await expectFailure(
        await t.api.get(
          instanceItemBase(t.orgId, instanceId, randomUUID())
        ),
        404,
        OnboardingErrorCode.HR_CHECKLIST_INSTANCE_ITEM_NOT_FOUND
      )
      await expectFailure(
        await t.api.get(instanceItemsBase(t.orgId, randomUUID())),
        404,
        OnboardingErrorCode.HR_CHECKLIST_INSTANCE_NOT_FOUND
      )
    })

    it("refuses to skip a required item but skips an optional one", async () => {
      const { t, instanceId, items } = seedInstanceWithItems([
        { isRequired: true },
        { isRequired: false },
      ])
      const [requiredId, optionalId] = items.map((i) => i.id)

      await expectFailure(
        await t.api.post(
          `${instanceItemBase(t.orgId, instanceId, requiredId!)}/skip`,
          { json: {} }
        ),
        409,
        OnboardingErrorCode.HR_CHECKLIST_INSTANCE_ITEM_INVALID_STATE
      )

      const skipped = await expectOk(
        await t.api.post<ChecklistInstanceItemDto>(
          `${instanceItemBase(t.orgId, instanceId, optionalId!)}/skip`,
          { json: { note: "Not needed" } }
        ),
        200
      )
      expect(skipped.status).toBe("SKIPPED")
    })

    it("reopens a completed item and refuses to reopen a pending one", async () => {
      const { t, instanceId, items } = seedInstanceWithItems(
        [{ status: "COMPLETED", completedBy: randomUUID() }],
        "COMPLETED"
      )
      const itemId = items[0]!.id

      const reopened = await expectOk(
        await t.api.post<ChecklistInstanceItemDto>(
          `${instanceItemBase(t.orgId, instanceId, itemId)}/reopen`
        ),
        200
      )
      expect(reopened.status).toBe("PENDING")

      const instance = await expectOk(
        await t.api.get<ChecklistInstanceDto>(instanceBase(t.orgId, instanceId)),
        200
      )
      expect(instance.status).toBe("IN_PROGRESS")

      await expectFailure(
        await t.api.post(
          `${instanceItemBase(t.orgId, instanceId, itemId)}/reopen`
        ),
        409,
        OnboardingErrorCode.HR_CHECKLIST_INSTANCE_ITEM_INVALID_STATE
      )
    })

    it("refuses to complete an item on a cancelled instance", async () => {
      const { t, instanceId, items } = seedInstanceWithItems(
        [{}],
        "CANCELLED"
      )
      await expectFailure(
        await t.api.post(
          `${instanceItemBase(t.orgId, instanceId, items[0]!.id)}/complete`,
          { json: {} }
        ),
        409,
        OnboardingErrorCode.HR_CHECKLIST_INSTANCE_ITEM_INVALID_STATE
      )
    })
  })

  /* --------------------------------------------------------------- Handovers */
  describe("asset handovers", () => {
    function seedInstance() {
      const instanceId = randomUUID()
      const templateId = randomUUID()
      const t = buildHarness({
        templates: [
          makeChecklistTemplateRow({ id: templateId, orgId: "org-1" }),
        ],
        instances: [
          makeChecklistInstanceRow({
            id: instanceId,
            orgId: "org-1",
            templateId,
          }),
        ],
      })
      t.fake.templateRepository.rows.get(templateId)!.orgId = t.orgId
      t.fake.instanceRepository.rows.get(instanceId)!.orgId = t.orgId
      return { t, instanceId }
    }

    it("creates, lists, gets and completes a handover", async () => {
      const { t, instanceId } = seedInstance()

      const created = await expectOk(
        await t.api.post<AssetHandoverDto>(handoversBase(t.orgId, instanceId), {
          json: { assetId: randomUUID(), note: "Laptop" },
        }),
        201
      )
      expect(created).toMatchObject({ status: "PENDING", note: "Laptop" })

      const list = await expectOk(
        await t.api.get<AssetHandoverOffsetListResponse>(
          handoversBase(t.orgId, instanceId)
        ),
        200
      )
      expect(list.total).toBe(1)

      const completed = await expectOk(
        await t.api.post<AssetHandoverDto>(
          `${handoverBase(t.orgId, instanceId, created.id)}/complete`,
          { json: {} }
        ),
        200
      )
      expect(completed).toMatchObject({
        status: "HANDED_OVER",
        handedBy: t.actorId,
      })
      expect(completed.handedAt).not.toBeNull()

      await expectFailure(
        await t.api.post(
          `${handoverBase(t.orgId, instanceId, created.id)}/complete`,
          { json: {} }
        ),
        409,
        OnboardingErrorCode.HR_ASSET_HANDOVER_INVALID_STATE
      )
    })

    it("404s an unknown instance and an unknown handover", async () => {
      const instanceId = randomUUID()
      const templateId = randomUUID()
      const handoverId = randomUUID()
      const t = buildHarness({
        templates: [
          makeChecklistTemplateRow({ id: templateId, orgId: "org-1" }),
        ],
        instances: [
          makeChecklistInstanceRow({
            id: instanceId,
            orgId: "org-1",
            templateId,
          }),
        ],
        handovers: [
          makeAssetHandoverRow({
            id: handoverId,
            orgId: "org-1",
            instanceId,
          }),
        ],
      })
      t.fake.templateRepository.rows.get(templateId)!.orgId = t.orgId
      t.fake.instanceRepository.rows.get(instanceId)!.orgId = t.orgId
      t.fake.handoverRepository.rows.get(handoverId)!.orgId = t.orgId

      await expectFailure(
        await t.api.get(handoversBase(t.orgId, randomUUID())),
        404,
        OnboardingErrorCode.HR_CHECKLIST_INSTANCE_NOT_FOUND
      )
      await expectFailure(
        await t.api.post(handoversBase(t.orgId, randomUUID()), {
          json: { assetId: randomUUID() },
        }),
        404,
        OnboardingErrorCode.HR_CHECKLIST_INSTANCE_NOT_FOUND
      )
      // The instance exists but the handover id does not.
      await expectFailure(
        await t.api.get(handoverBase(t.orgId, instanceId, randomUUID())),
        404,
        OnboardingErrorCode.HR_ASSET_HANDOVER_NOT_FOUND
      )
    })
  })

  /* --------------------------------------------------------------- Settlements */
  describe("final settlements", () => {
    function seedEmployee(t: Harness, status: "ACTIVE" | "TERMINATED") {
      const employeeId = randomUUID()
      t.fake.employee.addEmployee({
        id: employeeId,
        orgId: t.orgId,
        status,
        userId: null,
        firstNameEn: "E2E",
        lastNameEn: "Employee",
      })
      return employeeId
    }

    it("creates a DRAFT settlement with masked amounts and refuses a second live one", async () => {
      const t = buildHarness()
      const employeeId = seedEmployee(t, "ACTIVE")

      const created = await expectOk(
        await t.api.post<FinalSettlementDto>(settlementsBase(t.orgId), {
          json: { employeeId },
        }),
        201
      )
      expect(created).toMatchObject({
        employeeId,
        // The DTO carries the display name (fix round 5): the web
        // renders it instead of joining from a roster page.
        employeeName: "E2E Employee",
        status: "DRAFT",
        lines: [],
      })
      // No read_sensitive grant: amounts come back null (H7).
      expect(created.totalEarningsMinor).toBeNull()
      expect(created.netMinor).toBeNull()

      await expectFailure(
        await t.api.post(settlementsBase(t.orgId), {
          json: { employeeId },
        }),
        409,
        OnboardingErrorCode.HR_FINAL_SETTLEMENT_INVALID_STATE
      )
      await expectFailure(
        await t.api.post(settlementsBase(t.orgId), {
          json: { employeeId: randomUUID() },
        }),
        404,
        OnboardingErrorCode.HR_FINAL_SETTLEMENT_EMPLOYEE_NOT_FOUND
      )
    })

    it("reviews only once the employee is terminated", async () => {
      const activeId = randomUUID()
      const terminatedId = randomUUID()
      const draftActive = randomUUID()
      const draftTerminated = randomUUID()
      const t = buildHarness({
        settlements: [
          makeFinalSettlementRow({
            id: draftActive,
            orgId: "org-1",
            employeeId: activeId,
            status: "DRAFT",
          }),
          makeFinalSettlementRow({
            id: draftTerminated,
            orgId: "org-1",
            employeeId: terminatedId,
            status: "DRAFT",
          }),
        ],
      })
      for (const row of t.fake.settlementRepository.rows.values())
        row.orgId = t.orgId
      t.fake.employee.addEmployee({
        id: activeId,
        orgId: t.orgId,
        status: "ACTIVE",
        userId: null,
      })
      t.fake.employee.addEmployee({
        id: terminatedId,
        orgId: t.orgId,
        status: "TERMINATED",
        userId: null,
      })

      await expectFailure(
        await t.api.post(`${settlementBase(t.orgId, draftActive)}/review`),
        409,
        OnboardingErrorCode.HR_FINAL_SETTLEMENT_INVALID_STATE
      )

      const reviewed = await expectOk(
        await t.api.post<FinalSettlementDto>(
          `${settlementBase(t.orgId, draftTerminated)}/review`
        ),
        200
      )
      expect(reviewed).toMatchObject({
        status: "REVIEWED",
        reviewedBy: t.actorId,
      })

      await expectFailure(
        await t.api.post(`${settlementBase(t.orgId, draftTerminated)}/review`),
        409,
        OnboardingErrorCode.HR_FINAL_SETTLEMENT_INVALID_STATE
      )
      await expectFailure(
        await t.api.post(`${settlementBase(t.orgId, randomUUID())}/review`),
        404,
        OnboardingErrorCode.HR_FINAL_SETTLEMENT_NOT_FOUND
      )
    })

    it("refuses self-approval, requires a note while a balance is unrecovered, then approves", async () => {
      const creatorId = randomUUID()
      const approverId = randomUUID()
      const settlementId = randomUUID()
      const employeeId = randomUUID()
      const seed = {
        settlements: [
          makeFinalSettlementRow({
            id: settlementId,
            orgId: "org-1",
            employeeId,
            status: "REVIEWED",
            createdBy: creatorId,
          }),
        ],
        settlementLines: [
          makeFinalSettlementLineRow({
            id: randomUUID(),
            orgId: "org-1",
            settlementId,
            kind: "LOAN_RECOVERY",
            amountMinor: -1000,
          }),
        ],
      }
      // Self-approval: the actor IS the creator.
      const self = buildHarness(seed, creatorId)
      for (const row of self.fake.settlementRepository.rows.values())
        row.orgId = self.orgId
      for (const row of self.fake.settlementLineRepository.rows.values())
        row.orgId = self.orgId
      await expectFailure(
        await self.api.post(
          `${settlementBase(self.orgId, settlementId)}/approve`,
          { json: {} }
        ),
        403,
        OnboardingErrorCode.HR_FINAL_SETTLEMENT_FORBIDDEN
      )

      // Another approver: unrecovered 1000 needs a note first.
      const other = buildHarness(seed, approverId)
      for (const row of other.fake.settlementRepository.rows.values())
        row.orgId = other.orgId
      for (const row of other.fake.settlementLineRepository.rows.values())
        row.orgId = other.orgId
      await expectFailure(
        await other.api.post(
          `${settlementBase(other.orgId, settlementId)}/approve`,
          { json: {} }
        ),
        422,
        OnboardingErrorCode.HR_FINAL_SETTLEMENT_APPROVAL_NOTE_REQUIRED
      )
      const approved = await expectOk(
        await other.api.post<FinalSettlementDto>(
          `${settlementBase(other.orgId, settlementId)}/approve`,
          { json: { approvalNote: "Recovery stays open with payroll" } }
        ),
        200
      )
      expect(approved).toMatchObject({
        status: "APPROVED",
        approvedBy: approverId,
        approvalNote: "Recovery stays open with payroll",
      })
    })

    it("always refuses posting until the accounting surface lands", async () => {
      const settlementId = randomUUID()
      const t = buildHarness({
        settlements: [
          makeFinalSettlementRow({
            id: settlementId,
            orgId: "org-1",
            employeeId: randomUUID(),
            status: "APPROVED",
          }),
        ],
      })
      for (const row of t.fake.settlementRepository.rows.values())
        row.orgId = t.orgId

      await expectFailure(
        await t.api.post(`${settlementBase(t.orgId, settlementId)}/post`),
        409,
        OnboardingErrorCode.HR_FINAL_SETTLEMENT_POSTING_UNAVAILABLE
      )
      await expectFailure(
        await t.api.post(`${settlementBase(t.orgId, randomUUID())}/post`),
        404,
        OnboardingErrorCode.HR_FINAL_SETTLEMENT_NOT_FOUND
      )
    })

    it("deletes a DRAFT settlement with 204 and refuses a REVIEWED one", async () => {
      const draftId = randomUUID()
      const reviewedId = randomUUID()
      const t = buildHarness({
        settlements: [
          makeFinalSettlementRow({
            id: draftId,
            orgId: "org-1",
            employeeId: randomUUID(),
            status: "DRAFT",
          }),
          makeFinalSettlementRow({
            id: reviewedId,
            orgId: "org-1",
            employeeId: randomUUID(),
            status: "REVIEWED",
          }),
        ],
      })
      for (const row of t.fake.settlementRepository.rows.values())
        row.orgId = t.orgId

      await expectFailure(
        await t.api.delete(settlementBase(t.orgId, reviewedId)),
        409,
        OnboardingErrorCode.HR_FINAL_SETTLEMENT_INVALID_STATE
      )
      expectNoContent(await t.api.delete(settlementBase(t.orgId, draftId)))
      await expectFailure(
        await t.api.get(settlementBase(t.orgId, draftId)),
        404,
        OnboardingErrorCode.HR_FINAL_SETTLEMENT_NOT_FOUND
      )
    })

    it("shows amounts only with read_sensitive, on detail and list", async () => {
      const settlementId = randomUUID()
      const t = buildHarness({
        settlements: [
          makeFinalSettlementRow({
            id: settlementId,
            orgId: "org-1",
            employeeId: randomUUID(),
            status: "DRAFT",
          }),
        ],
        settlementLines: [
          makeFinalSettlementLineRow({
            id: randomUUID(),
            orgId: "org-1",
            settlementId,
            kind: "SALARY_TO_DATE",
            amountMinor: 50000,
          }),
        ],
      })
      for (const row of t.fake.settlementRepository.rows.values())
        row.orgId = t.orgId
      for (const row of t.fake.settlementLineRepository.rows.values())
        row.orgId = t.orgId

      const masked = await expectOk(
        await t.api.get<FinalSettlementDto>(
          settlementBase(t.orgId, settlementId)
        ),
        200
      )
      expect(masked.totalEarningsMinor).toBeNull()
      expect(masked.lines).toHaveLength(1)
      // Line amounts follow the same grant (D-SEC-5/G1).
      expect(masked.lines[0]?.amountMinor).toBeNull()
      expect(masked.lines[0]?.sourceData).toBeNull()

      const maskedList = await expectOk(
        await t.api.get<FinalSettlementOffsetListResponse>(
          settlementsBase(t.orgId)
        ),
        200
      )
      expect(maskedList.items[0]?.totalEarningsMinor).toBeNull()
      // Masked reads write no sensitive-read entry.
      expect(
        t.fake.activityLog.entries.filter(
          (e) => e.action === "hr_final_settlement.sensitive_read"
        )
      ).toEqual([])

      t.fake.permissions.allow("read_sensitive:hr-final-settlement")
      const shown = await expectOk(
        await t.api.get<FinalSettlementDto>(
          settlementBase(t.orgId, settlementId)
        ),
        200
      )
      expect(shown.totalEarningsMinor).toBe("50000")
      expect(shown.netMinor).toBe("50000")
      expect(shown.lines[0]?.amountMinor).toBe("50000")
      const shownList = await expectOk(
        await t.api.get<FinalSettlementOffsetListResponse>(
          settlementsBase(t.orgId)
        ),
        200
      )
      expect(shownList.items[0]?.totalEarningsMinor).toBe("50000")
      // One required entry per unmasked disclosure (#464).
      const sensitive = t.fake.activityLog.entries.filter(
        (e) => e.action === "hr_final_settlement.sensitive_read"
      )
      expect(sensitive.map((e) => e.metadata)).toEqual([
        {
          grant: "read_sensitive:hr-final-settlement",
          surface: "detail",
        },
        { grant: "read_sensitive:hr-final-settlement", surface: "list" },
      ])
      expect(sensitive.every((e) => e.resourceId === settlementId)).toBe(true)
      expect(JSON.stringify(sensitive)).not.toContain("50000")
    })

    it("audits create, review and approve disclosures; list emits per row (#464)", async () => {
      const employeeId = randomUUID()
      const settlementId = randomUUID()
      const secondId = randomUUID()
      const t = buildHarness({
        settlements: [
          makeFinalSettlementRow({
            id: settlementId,
            orgId: "org-1",
            employeeId,
            status: "DRAFT",
          }),
          makeFinalSettlementRow({
            id: secondId,
            orgId: "org-1",
            employeeId: randomUUID(),
            status: "DRAFT",
          }),
        ],
        settlementLines: [
          makeFinalSettlementLineRow({
            id: randomUUID(),
            orgId: "org-1",
            settlementId,
            amountMinor: 50000,
          }),
        ],
      })
      for (const row of t.fake.settlementRepository.rows.values())
        row.orgId = t.orgId
      for (const row of t.fake.settlementLineRepository.rows.values())
        row.orgId = t.orgId
      t.fake.employee.addEmployee({
        id: employeeId,
        orgId: t.orgId,
        status: "TERMINATED",
        userId: null,
      })
      t.fake.permissions.allow("read_sensitive:hr-final-settlement")

      const createdFor = seedEmployee(t, "ACTIVE")
      await expectOk(
        await t.api.post<FinalSettlementDto>(settlementsBase(t.orgId), {
          json: { employeeId: createdFor },
        }),
        201
      )
      await expectOk(
        await t.api.post<FinalSettlementDto>(
          `${settlementBase(t.orgId, settlementId)}/review`
        ),
        200
      )
      await expectOk(
        await t.api.post<FinalSettlementDto>(
          `${settlementBase(t.orgId, settlementId)}/approve`,
          { json: {} }
        ),
        200
      )
      await expectOk(
        await t.api.get<FinalSettlementOffsetListResponse>(
          settlementsBase(t.orgId)
        ),
        200
      )
      // A 404 discloses nothing and writes no entry.
      await expectFailure(
        await t.api.get(settlementBase(t.orgId, randomUUID())),
        404,
        OnboardingErrorCode.HR_FINAL_SETTLEMENT_NOT_FOUND
      )

      const sensitive = t.fake.activityLog.entries.filter(
        (e) => e.action === "hr_final_settlement.sensitive_read"
      )
      expect(
        sensitive.map(
          (e) => (e.metadata as { surface: string }).surface
        )
      ).toEqual(["create", "review", "approve", "list", "list", "list"])
      // The three list entries name the three listed settlements.
      expect(
        new Set(sensitive.slice(3).map((e) => e.resourceId)).size
      ).toBe(3)
      expect(
        t.fake.activityLog.calls
          .filter(
            (c) => c.entry.action === "hr_final_settlement.sensitive_read"
          )
          .every((c) => c.opts?.required === true)
      ).toBe(true)
    })

    it("masks amounts when the sensitive-read entry fails, write stands (#464)", async () => {
      const settlementId = randomUUID()
      const t = buildHarness({
        settlements: [
          makeFinalSettlementRow({
            id: settlementId,
            orgId: "org-1",
            employeeId: randomUUID(),
            status: "DRAFT",
          }),
        ],
        settlementLines: [
          makeFinalSettlementLineRow({
            id: randomUUID(),
            orgId: "org-1",
            settlementId,
            amountMinor: 50000,
            sourceData: { outstandingMinor: "50000" },
          }),
        ],
      })
      for (const row of t.fake.settlementRepository.rows.values())
        row.orgId = t.orgId
      for (const row of t.fake.settlementLineRepository.rows.values())
        row.orgId = t.orgId
      t.fake.permissions.allow("read_sensitive:hr-final-settlement")

      t.fake.activityLog.failNext = true
      const masked = await expectOk(
        await t.api.get<FinalSettlementDto>(
          settlementBase(t.orgId, settlementId)
        ),
        200
      )
      expect(masked.totalEarningsMinor).toBeNull()
      expect(masked.lines[0]?.amountMinor).toBeNull()
      expect(masked.lines[0]?.sourceData).toBeNull()

      // The create still stands; only its response is masked.
      const employeeId = seedEmployee(t, "ACTIVE")
      t.fake.activityLog.failNext = true
      const created = await expectOk(
        await t.api.post<FinalSettlementDto>(settlementsBase(t.orgId), {
          json: { employeeId },
        }),
        201
      )
      expect(created.totalEarningsMinor).toBeNull()
      expect(
        t.fake.activityLog.entries.some(
          (e) => e.action === "hr_final_settlement.created"
        )
      ).toBe(true)
      expect(
        t.fake.activityLog.entries.some(
          (e) => e.action === "hr_final_settlement.sensitive_read"
        )
      ).toBe(false)
    })
  })

  /* ------------------------------------------------------------ Settlement lines */
  describe("final settlement lines", () => {
    function seedDraft() {
      const settlementId = randomUUID()
      const t = buildHarness({
        settlements: [
          makeFinalSettlementRow({
            id: settlementId,
            orgId: "org-1",
            employeeId: randomUUID(),
            status: "DRAFT",
          }),
        ],
      })
      for (const row of t.fake.settlementRepository.rows.values())
        row.orgId = t.orgId
      // Line amounts are masked without the grant (G1); these flow
      // tests assert the amounts, so the actor holds it.
      t.fake.permissions.allow("read_sensitive:hr-final-settlement")
      return { t, settlementId }
    }

    it("creates a line and enforces the sign rule", async () => {
      const { t, settlementId } = seedDraft()

      const created = await expectOk(
        await t.api.post<FinalSettlementLineDto>(
          settlementLinesBase(t.orgId, settlementId),
          {
            json: {
              kind: "SALARY_TO_DATE",
              label: "Salary to date",
              amountMinor: "50000",
            },
          }
        ),
        201
      )
      expect(created).toMatchObject({
        settlementId,
        kind: "SALARY_TO_DATE",
        amountMinor: "50000",
      })

      // A recovery kind with a positive amount, and an earning kind with
      // a negative amount, are both refused.
      await expectFailure(
        await t.api.post(settlementLinesBase(t.orgId, settlementId), {
          json: {
            kind: "LOAN_RECOVERY",
            label: "Loan",
            amountMinor: "100",
          },
        }),
        409,
        OnboardingErrorCode.HR_FINAL_SETTLEMENT_LINE_INVALID_STATE
      )
      await expectFailure(
        await t.api.post(settlementLinesBase(t.orgId, settlementId), {
          json: {
            kind: "SALARY_TO_DATE",
            label: "Salary",
            amountMinor: "-100",
          },
        }),
        409,
        OnboardingErrorCode.HR_FINAL_SETTLEMENT_LINE_INVALID_STATE
      )
    })

    it("refuses an unknown source and a recovery above the outstanding balance", async () => {
      const { t, settlementId } = seedDraft()
      const loanId = randomUUID()
      t.fake.sources.addLoan(t.orgId, loanId, "500")

      await expectFailure(
        await t.api.post(settlementLinesBase(t.orgId, settlementId), {
          json: {
            kind: "LOAN_RECOVERY",
            sourceType: "LOAN",
            sourceId: randomUUID(),
            label: "Loan",
            amountMinor: "-100",
          },
        }),
        404,
        OnboardingErrorCode.HR_FINAL_SETTLEMENT_LINE_SOURCE_NOT_FOUND
      )
      await expectFailure(
        await t.api.post(settlementLinesBase(t.orgId, settlementId), {
          json: {
            kind: "LOAN_RECOVERY",
            sourceType: "LOAN",
            sourceId: loanId,
            label: "Loan",
            amountMinor: "-1000",
          },
        }),
        409,
        OnboardingErrorCode.HR_FINAL_SETTLEMENT_RECOVERY_EXCEEDS_BALANCE
      )
      const within = await expectOk(
        await t.api.post<FinalSettlementLineDto>(
          settlementLinesBase(t.orgId, settlementId),
          {
            json: {
              kind: "LOAN_RECOVERY",
              sourceType: "LOAN",
              sourceId: loanId,
              label: "Loan",
              amountMinor: "-500",
            },
          }
        ),
        201
      )
      expect(within.amountMinor).toBe("-500")

      const leaveTypeId = randomUUID()
      t.fake.sources.addLeaveType(t.orgId, leaveTypeId)
      const leave = await expectOk(
        await t.api.post<FinalSettlementLineDto>(
          settlementLinesBase(t.orgId, settlementId),
          {
            json: {
              kind: "LEAVE_PAYOUT",
              sourceType: "LEAVE_TYPE",
              sourceId: leaveTypeId,
              label: "Unused leave",
              amountMinor: "0",
              balanceHalfUnits: 10,
            },
          }
        ),
        201
      )
      expect(leave.balanceHalfUnits).toBe(10)
    })

    it("lists, gets, updates and deletes lines while DRAFT", async () => {
      const settlementId = randomUUID()
      const lineId = randomUUID()
      const t = buildHarness({
        settlements: [
          makeFinalSettlementRow({
            id: settlementId,
            orgId: "org-1",
            employeeId: randomUUID(),
            status: "DRAFT",
          }),
        ],
        settlementLines: [
          makeFinalSettlementLineRow({
            id: lineId,
            orgId: "org-1",
            settlementId,
            kind: "SALARY_TO_DATE",
            label: "Salary",
            amountMinor: 50000,
          }),
        ],
      })
      for (const row of t.fake.settlementRepository.rows.values())
        row.orgId = t.orgId
      for (const row of t.fake.settlementLineRepository.rows.values())
        row.orgId = t.orgId

      const list = await expectOk(
        await t.api.get<FinalSettlementLineOffsetListResponse>(
          settlementLinesBase(t.orgId, settlementId)
        ),
        200
      )
      expect(list.total).toBe(1)

      const fetched = await expectOk(
        await t.api.get<FinalSettlementLineDto>(
          settlementLineBase(t.orgId, settlementId, lineId)
        ),
        200
      )
      expect(fetched.label).toBe("Salary")

      const updated = await expectOk(
        await t.api.patch<FinalSettlementLineDto>(
          settlementLineBase(t.orgId, settlementId, lineId),
          { json: { label: "Salary to date (revised)" } }
        ),
        200
      )
      expect(updated.label).toBe("Salary to date (revised)")

      // The kind never changes on update: a negative amount on an
      // earning line is refused.
      await expectFailure(
        await t.api.patch(
          settlementLineBase(t.orgId, settlementId, lineId),
          { json: { amountMinor: "-1" } }
        ),
        409,
        OnboardingErrorCode.HR_FINAL_SETTLEMENT_LINE_INVALID_STATE
      )

      expectNoContent(
        await t.api.delete(settlementLineBase(t.orgId, settlementId, lineId))
      )
      await expectFailure(
        await t.api.get(settlementLineBase(t.orgId, settlementId, lineId)),
        404,
        OnboardingErrorCode.HR_FINAL_SETTLEMENT_LINE_NOT_FOUND
      )
      await expectFailure(
        await t.api.get(settlementLinesBase(t.orgId, randomUUID())),
        404,
        OnboardingErrorCode.HR_FINAL_SETTLEMENT_NOT_FOUND
      )
    })

    it("refuses line changes once the settlement leaves DRAFT", async () => {
      const settlementId = randomUUID()
      const lineId = randomUUID()
      const t = buildHarness({
        settlements: [
          makeFinalSettlementRow({
            id: settlementId,
            orgId: "org-1",
            employeeId: randomUUID(),
            status: "REVIEWED",
          }),
        ],
        settlementLines: [
          makeFinalSettlementLineRow({
            id: lineId,
            orgId: "org-1",
            settlementId,
          }),
        ],
      })
      for (const row of t.fake.settlementRepository.rows.values())
        row.orgId = t.orgId
      for (const row of t.fake.settlementLineRepository.rows.values())
        row.orgId = t.orgId

      await expectFailure(
        await t.api.post(settlementLinesBase(t.orgId, settlementId), {
          json: {
            kind: "OTHER_EARNING",
            label: "Extra",
            amountMinor: "1",
          },
        }),
        409,
        OnboardingErrorCode.HR_FINAL_SETTLEMENT_LINE_INVALID_STATE
      )
      await expectFailure(
        await t.api.patch(
          settlementLineBase(t.orgId, settlementId, lineId),
          { json: { label: "Changed" } }
        ),
        409,
        OnboardingErrorCode.HR_FINAL_SETTLEMENT_LINE_INVALID_STATE
      )
      await expectFailure(
        await t.api.delete(settlementLineBase(t.orgId, settlementId, lineId)),
        409,
        OnboardingErrorCode.HR_FINAL_SETTLEMENT_LINE_INVALID_STATE
      )
    })
    it("masks standalone line amounts without the grant and audits with it (G1, #464)", async () => {
      const settlementId = randomUUID()
      const lineId = randomUUID()
      const t = buildHarness({
        settlements: [
          makeFinalSettlementRow({
            id: settlementId,
            orgId: "org-1",
            employeeId: randomUUID(),
            status: "DRAFT",
          }),
        ],
        settlementLines: [
          makeFinalSettlementLineRow({
            id: lineId,
            orgId: "org-1",
            settlementId,
            amountMinor: 50000,
            sourceData: { outstandingMinor: "50000" },
          }),
        ],
      })
      for (const row of t.fake.settlementRepository.rows.values())
        row.orgId = t.orgId
      for (const row of t.fake.settlementLineRepository.rows.values())
        row.orgId = t.orgId

      // Without read_sensitive every standalone line surface masks
      // amountMinor and sourceData, and writes no entry.
      const maskedGet = await expectOk(
        await t.api.get<FinalSettlementLineDto>(
          settlementLineBase(t.orgId, settlementId, lineId)
        ),
        200
      )
      expect(maskedGet.amountMinor).toBeNull()
      expect(maskedGet.sourceData).toBeNull()
      const maskedList = await expectOk(
        await t.api.get<FinalSettlementLineOffsetListResponse>(
          settlementLinesBase(t.orgId, settlementId)
        ),
        200
      )
      expect(maskedList.items[0]?.amountMinor).toBeNull()
      const maskedCreate = await expectOk(
        await t.api.post<FinalSettlementLineDto>(
          settlementLinesBase(t.orgId, settlementId),
          {
            json: {
              kind: "OTHER_EARNING",
              label: "Extra",
              amountMinor: "100",
            },
          }
        ),
        201
      )
      expect(maskedCreate.amountMinor).toBeNull()
      const maskedUpdate = await expectOk(
        await t.api.patch<FinalSettlementLineDto>(
          settlementLineBase(t.orgId, settlementId, lineId),
          { json: { label: "Salary (revised)" } }
        ),
        200
      )
      expect(maskedUpdate.amountMinor).toBeNull()
      expect(
        t.fake.activityLog.entries.filter(
          (e) => e.action === "hr_final_settlement.sensitive_read"
        )
      ).toEqual([])

      // With the grant the amounts show and each disclosure is
      // audited against the settlement, one entry per list row.
      t.fake.permissions.allow("read_sensitive:hr-final-settlement")
      const shownGet = await expectOk(
        await t.api.get<FinalSettlementLineDto>(
          settlementLineBase(t.orgId, settlementId, lineId)
        ),
        200
      )
      expect(shownGet.amountMinor).toBe("50000")
      expect(shownGet.sourceData).toEqual({ outstandingMinor: "50000" })
      const shownList = await expectOk(
        await t.api.get<FinalSettlementLineOffsetListResponse>(
          settlementLinesBase(t.orgId, settlementId)
        ),
        200
      )
      expect(shownList.items).toHaveLength(2)
      await expectOk(
        await t.api.post<FinalSettlementLineDto>(
          settlementLinesBase(t.orgId, settlementId),
          {
            json: {
              kind: "OTHER_EARNING",
              label: "More",
              amountMinor: "200",
            },
          }
        ),
        201
      )
      await expectOk(
        await t.api.patch<FinalSettlementLineDto>(
          settlementLineBase(t.orgId, settlementId, lineId),
          { json: { label: "Salary (final)" } }
        ),
        200
      )
      const sensitive = t.fake.activityLog.entries.filter(
        (e) => e.action === "hr_final_settlement.sensitive_read"
      )
      expect(
        sensitive.map((e) => (e.metadata as { surface: string }).surface)
      ).toEqual(["detail", "list", "list", "create", "update"])
      expect(sensitive.every((e) => e.resourceId === settlementId)).toBe(true)
      expect(JSON.stringify(sensitive)).not.toContain("50000")

      // A failed required entry masks the line response instead.
      t.fake.activityLog.failNext = true
      const fallback = await expectOk(
        await t.api.get<FinalSettlementLineDto>(
          settlementLineBase(t.orgId, settlementId, lineId)
        ),
        200
      )
      expect(fallback.amountMinor).toBeNull()
      expect(fallback.sourceData).toBeNull()
    })
  })

  /* -------------------------------------------------------------- Cross-tenant */
  describe("cross-tenant", () => {
    it("isolates organizations: a row from another org is a 404", async () => {
      const templateId = randomUUID()
      const a = buildHarness({
        templates: [
          makeChecklistTemplateRow({ id: templateId, orgId: "org-1" }),
        ],
      })
      a.fake.templateRepository.rows.get(templateId)!.orgId = a.orgId
      const b = buildHarness()

      await expectFailure(
        await b.api.get(templateBase(b.orgId, templateId)),
        404,
        OnboardingErrorCode.HR_CHECKLIST_TEMPLATE_NOT_FOUND
      )
    })
  })

  /* Note: HR_FINAL_SETTLEMENT_LEAVE_VALUE_UNAVAILABLE and
   * HR_FINAL_SETTLEMENT_SALARY_UNAVAILABLE are in the error table and the
   * intl files, but no service path returns them today (all amounts are
   * reviewer-entered, D-ONB-3 — see onboarding.errors.ts), so no route can
   * produce them and they have no test here. The per-resource *_FORBIDDEN
   * and *_MODULE_DISABLED codes are likewise unreachable through the
   * routes: the services answer scope denials and the module gate with
   * ROLE_PERMISSION_DENIED and HR_ONBOARDING_MODULE_DISABLED. */
})
