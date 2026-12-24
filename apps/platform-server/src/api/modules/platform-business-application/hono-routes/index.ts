import { createRoute } from "@hono/zod-openapi"
import { z } from "@avuny/zod"
import { createOpenAPIRouter, handleResult } from "@avuny/hono"
import { globalErrorResponses } from "@avuny/utils"
import { TranslationErrorCode } from "@avuny/contracts/translations"
import {
  BaApplicationSummarySchema,
  BaMigrateResultSchema,
  BaOrgAssignmentListSchema,
  BaRolloutPreviewSchema,
  PlatformBaMigrateSchema,
  BaOrgAssignmentSummarySchema,
  PlatformBaOrgAssignmentUpsertSchema,
  BaModeUpsertSchema,
  BaModuleAssignmentSchema,
  BaSectionUpsertSchema,
  BaValidationProblemSchema,
  BaVersionDetailSchema,
  BaVersionSummarySchema,
  BaWidgetAssignmentSchema,
  PlatformAuthErrorCode as AuthCode,
  PlatformBaApplicationCloneSchema,
  PlatformBaApplicationCreateSchema,
  PlatformBaApplicationUpdateSchema,
  PlatformBaPublishSchema,
  PlatformBusinessApplicationErrorCode as Code,
  PlatformManagementErrorCode as MgmtCode,
} from "@avuny/contracts/platform-admin"
import {
  platformBusinessApplicationErrorsHttpMap as errors,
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
import * as svc from "../platform-business-application.service.js"
import * as assignSvc from "../organization-assignment.service.js"
import * as rolloutSvc from "../organization-rollout.service.js"

const errorMap = { ...errors, ...platformManagementErrorsHttpMap }
const allCodes = Object.values(Code) as [string, ...string[]]
const writeCodes = [
  ...allCodes,
  ...Object.values(TranslationErrorCode),
] as [string, ...string[]]
const base = {
  404: jsonError("Not found", allCodes),
  409: jsonError("Conflict", allCodes),
  422: jsonError("Invalid", writeCodes),
  401: jsonError("Unauthenticated", [AuthCode.UNAUTHENTICATED]),
  403: jsonError("Permission denied", [MgmtCode.PERMISSION_DENIED]),
  ...globalErrorResponses,
}
const body = <T extends z.ZodTypeAny>(schema: T) => ({
  content: { "application/json": { schema } },
})

const appP = z.object({ applicationId: z.string().uuid() })
const verP = appP.extend({ versionId: z.string().uuid() })
const modeP = appP.extend({ modeKey: z.string().min(1).max(60) })
const sectionP = modeP.extend({ sectionKey: z.string().min(1).max(60) })
const secModP = sectionP.extend({ moduleKey: z.string().min(1).max(100) })
const widgetP = modeP.extend({ widgetKey: z.string().min(1).max(100) })

const AppEnv = z.object({ application: BaApplicationSummarySchema })
const AppList = z.object({ applications: z.array(BaApplicationSummarySchema) })
const AppDetail = z.object({
  application: BaApplicationSummarySchema,
  versions: z.array(BaVersionSummarySchema),
})
const AppCreated = z.object({
  application: BaApplicationSummarySchema,
  draft: BaVersionSummarySchema,
})
const VerDetail = z.object({ version: BaVersionDetailSchema })
const VerSummary = z.object({ version: BaVersionSummarySchema })
const Problems = z.object({ problems: z.array(BaValidationProblemSchema) })
const Catalog = z.object({
  modules: z.array(z.unknown()),
  widgets: z.array(z.unknown()),
})
const ModulesBody = z.object({
  moduleKeys: z.array(z.string().min(1).max(100)),
})
const ModeBody = BaModeUpsertSchema.omit({ key: true })
const SectionBody = BaSectionUpsertSchema.omit({ modeKey: true, key: true })
const OrderBody = BaModuleAssignmentSchema.pick({ order: true })
const WidgetBody = BaWidgetAssignmentSchema.pick({ order: true, size: true })

/** Business Application editor routes (#733): apps, drafts, validate, publish, retire. */
export const createPlatformBusinessApplicationRoutes = ({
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
    moduleName: "platform-business-application",
  }
  const tags = ["platform-business-application"]

  const catalog = createRoute({
    method: "get",
    path: "/platform-business-application-catalog",
    operationId: "platformBaCatalog",
    tags,
    summary: "The code-owned module and widget catalog the editors select from",
    middleware: need("read:platform-business-application"),
    responses: { ...base, 200: jsonOk("Catalog", Catalog) },
  })
  router.use(honoPath(catalog.path), requireAuth)
  router.openapi(catalog, async (c) =>
    handleResult({ c, result: await svc.getEditorCatalog(), ...opts })
  )

  const list = createRoute({
    method: "get",
    path: "/platform-business-applications",
    operationId: "platformBaList",
    tags,
    summary: "List Business Applications",
    middleware: need("read:platform-business-application"),
    responses: { ...base, 200: jsonOk("Applications", AppList) },
  })
  router.use(honoPath(list.path), requireAuth)
  router.openapi(list, async (c) =>
    handleResult({ c, result: await svc.listApplications(db), ...opts })
  )

  const create = createRoute({
    method: "post",
    path: "/platform-business-applications",
    operationId: "platformBaCreate",
    tags,
    summary: "Create a Business Application with an empty draft",
    middleware: need("create:platform-business-application"),
    request: { body: body(PlatformBaApplicationCreateSchema) },
    responses: { ...base, 200: jsonOk("Created", AppCreated) },
  })
  router.use(honoPath(create.path), requireAuth)
  router.openapi(create, async (c) =>
    handleResult({
      c,
      result: await svc.createApplication(
        db,
        c.get("platformAdmin"),
        c.req.valid("json"),
        getRequestContext(c)
      ),
      ...opts,
    })
  )

  const get = createRoute({
    method: "get",
    path: "/platform-business-applications/{applicationId}",
    operationId: "platformBaGet",
    tags,
    summary: "One application with its versions",
    middleware: need("read:platform-business-application"),
    request: { params: appP },
    responses: { ...base, 200: jsonOk("Application", AppDetail) },
  })
  router.use(honoPath(get.path), requireAuth)
  router.openapi(get, async (c) =>
    handleResult({
      c,
      result: await svc.getApplication(db, c.req.valid("param").applicationId),
      ...opts,
    })
  )

  const patch = createRoute({
    method: "patch",
    path: "/platform-business-applications/{applicationId}",
    operationId: "platformBaUpdate",
    tags,
    summary: "Edit application label, description and icon",
    middleware: need("update:platform-business-application"),
    request: { params: appP, body: body(PlatformBaApplicationUpdateSchema) },
    responses: { ...base, 200: jsonOk("Application", AppEnv) },
  })
  router.use(honoPath(patch.path), requireAuth)
  router.openapi(patch, async (c) =>
    handleResult({
      c,
      result: await svc.updateApplication(
        db,
        c.get("platformAdmin"),
        c.req.valid("param").applicationId,
        c.req.valid("json"),
        getRequestContext(c)
      ),
      ...opts,
    })
  )

  const clone = createRoute({
    method: "post",
    path: "/platform-business-applications/{applicationId}/clone",
    operationId: "platformBaClone",
    tags,
    summary: "Clone an application into a new key with a draft",
    middleware: need("clone:platform-business-application"),
    request: { params: appP, body: body(PlatformBaApplicationCloneSchema) },
    responses: { ...base, 200: jsonOk("Cloned", AppCreated) },
  })
  router.use(honoPath(clone.path), requireAuth)
  router.openapi(clone, async (c) =>
    handleResult({
      c,
      result: await svc.cloneApplication(
        db,
        c.get("platformAdmin"),
        c.req.valid("param").applicationId,
        c.req.valid("json"),
        getRequestContext(c)
      ),
      ...opts,
    })
  )

  const archive = createRoute({
    method: "post",
    path: "/platform-business-applications/{applicationId}/archive",
    operationId: "platformBaArchive",
    tags,
    summary: "Archive an application",
    middleware: need("archive:platform-business-application"),
    request: { params: appP },
    responses: { ...base, 200: jsonOk("Archived", AppEnv) },
  })
  router.use(honoPath(archive.path), requireAuth)
  router.openapi(archive, async (c) =>
    handleResult({
      c,
      result: await svc.archiveApplication(
        db,
        c.get("platformAdmin"),
        c.req.valid("param").applicationId,
        getRequestContext(c)
      ),
      ...opts,
    })
  )

  const retire = createRoute({
    method: "post",
    path: "/platform-business-applications/{applicationId}/retire",
    operationId: "platformBaRetire",
    tags,
    summary: "Retire an application (terminal)",
    middleware: need("retire:platform-business-application"),
    request: { params: appP },
    responses: { ...base, 200: jsonOk("Retired", AppEnv) },
  })
  router.use(honoPath(retire.path), requireAuth)
  router.openapi(retire, async (c) =>
    handleResult({
      c,
      result: await svc.retireApplication(
        db,
        c.get("platformAdmin"),
        c.req.valid("param").applicationId,
        getRequestContext(c)
      ),
      ...opts,
    })
  )

  const version = createRoute({
    method: "get",
    path: "/platform-business-applications/{applicationId}/versions/{versionId}",
    operationId: "platformBaGetVersion",
    tags,
    summary: "A version with modes, sections, modules and widgets",
    middleware: need("read:platform-business-application"),
    request: { params: verP },
    responses: { ...base, 200: jsonOk("Version", VerDetail) },
  })
  router.use(honoPath(version.path), requireAuth)
  router.openapi(version, async (c) => {
    const p = c.req.valid("param")
    return handleResult({
      c,
      result: await svc.getVersionDetail(db, p.applicationId, p.versionId),
      ...opts,
    })
  })

  const modules = createRoute({
    method: "put",
    path: "/platform-business-applications/{applicationId}/draft/modules",
    operationId: "platformBaSetDraftModules",
    tags,
    summary:
      "Replace the draft module allow-list (opens the draft when missing)",
    middleware: need("update:platform-business-application"),
    request: { params: appP, body: body(ModulesBody) },
    responses: { ...base, 200: jsonOk("Draft", VerDetail) },
  })
  router.use(honoPath(modules.path), requireAuth)
  router.openapi(modules, async (c) =>
    handleResult({
      c,
      result: await svc.setDraftModules(
        db,
        c.get("platformAdmin"),
        c.req.valid("param").applicationId,
        c.req.valid("json").moduleKeys,
        getRequestContext(c)
      ),
      ...opts,
    })
  )

  const putMode = createRoute({
    method: "put",
    path: "/platform-business-applications/{applicationId}/draft/modes/{modeKey}",
    operationId: "platformBaUpsertDraftMode",
    tags,
    summary: "Create or edit a draft mode",
    middleware: need("update:platform-business-application"),
    request: { params: modeP, body: body(ModeBody) },
    responses: { ...base, 200: jsonOk("Draft", VerDetail) },
  })
  router.use(honoPath(putMode.path), requireAuth)
  router.openapi(putMode, async (c) => {
    const p = c.req.valid("param")
    return handleResult({
      c,
      result: await svc.upsertDraftMode(
        db,
        c.get("platformAdmin"),
        p.applicationId,
        p.modeKey,
        c.req.valid("json"),
        getRequestContext(c)
      ),
      ...opts,
    })
  })

  const delMode = createRoute({
    method: "delete",
    path: "/platform-business-applications/{applicationId}/draft/modes/{modeKey}",
    operationId: "platformBaRemoveDraftMode",
    tags,
    summary: "Remove a mode from the draft",
    middleware: need("update:platform-business-application"),
    request: { params: modeP },
    responses: { ...base, 200: jsonOk("Draft", VerDetail) },
  })
  router.use(honoPath(delMode.path), requireAuth)
  router.openapi(delMode, async (c) => {
    const p = c.req.valid("param")
    return handleResult({
      c,
      result: await svc.removeDraftMode(
        db,
        c.get("platformAdmin"),
        p.applicationId,
        p.modeKey,
        getRequestContext(c)
      ),
      ...opts,
    })
  })

  const putSection = createRoute({
    method: "put",
    path: "/platform-business-applications/{applicationId}/draft/modes/{modeKey}/sections/{sectionKey}",
    operationId: "platformBaUpsertDraftSection",
    tags,
    summary: "Create or edit a draft section",
    middleware: need("update:platform-business-application"),
    request: { params: sectionP, body: body(SectionBody) },
    responses: { ...base, 200: jsonOk("Draft", VerDetail) },
  })
  router.use(honoPath(putSection.path), requireAuth)
  router.openapi(putSection, async (c) => {
    const p = c.req.valid("param")
    return handleResult({
      c,
      result: await svc.upsertDraftSection(
        db,
        c.get("platformAdmin"),
        p.applicationId,
        p.modeKey,
        p.sectionKey,
        c.req.valid("json"),
        getRequestContext(c)
      ),
      ...opts,
    })
  })

  const delSection = createRoute({
    method: "delete",
    path: "/platform-business-applications/{applicationId}/draft/modes/{modeKey}/sections/{sectionKey}",
    operationId: "platformBaRemoveDraftSection",
    tags,
    summary: "Remove a section from the draft",
    middleware: need("update:platform-business-application"),
    request: { params: sectionP },
    responses: { ...base, 200: jsonOk("Draft", VerDetail) },
  })
  router.use(honoPath(delSection.path), requireAuth)
  router.openapi(delSection, async (c) => {
    const p = c.req.valid("param")
    return handleResult({
      c,
      result: await svc.removeDraftSection(
        db,
        c.get("platformAdmin"),
        p.applicationId,
        p.modeKey,
        p.sectionKey,
        getRequestContext(c)
      ),
      ...opts,
    })
  })

  const putModuleAssign = createRoute({
    method: "put",
    path: "/platform-business-applications/{applicationId}/draft/modes/{modeKey}/sections/{sectionKey}/modules/{moduleKey}",
    operationId: "platformBaAssignDraftModule",
    tags,
    summary: "Assign a catalog module to a draft section",
    middleware: need("update:platform-business-application"),
    request: { params: secModP, body: body(OrderBody) },
    responses: { ...base, 200: jsonOk("Draft", VerDetail) },
  })
  router.use(honoPath(putModuleAssign.path), requireAuth)
  router.openapi(putModuleAssign, async (c) => {
    const p = c.req.valid("param")
    return handleResult({
      c,
      result: await svc.assignDraftModule(
        db,
        c.get("platformAdmin"),
        p.applicationId,
        p.modeKey,
        p.sectionKey,
        p.moduleKey,
        c.req.valid("json").order,
        getRequestContext(c)
      ),
      ...opts,
    })
  })

  const delModuleAssign = createRoute({
    method: "delete",
    path: "/platform-business-applications/{applicationId}/draft/modes/{modeKey}/sections/{sectionKey}/modules/{moduleKey}",
    operationId: "platformBaUnassignDraftModule",
    tags,
    summary: "Unassign a module from a draft section",
    middleware: need("update:platform-business-application"),
    request: { params: secModP },
    responses: { ...base, 200: jsonOk("Draft", VerDetail) },
  })
  router.use(honoPath(delModuleAssign.path), requireAuth)
  router.openapi(delModuleAssign, async (c) => {
    const p = c.req.valid("param")
    return handleResult({
      c,
      result: await svc.unassignDraftModule(
        db,
        c.get("platformAdmin"),
        p.applicationId,
        p.modeKey,
        p.sectionKey,
        p.moduleKey,
        getRequestContext(c)
      ),
      ...opts,
    })
  })

  const putWidget = createRoute({
    method: "put",
    path: "/platform-business-applications/{applicationId}/draft/modes/{modeKey}/widgets/{widgetKey}",
    operationId: "platformBaAssignDraftWidget",
    tags,
    summary: "Assign a catalog widget to a draft mode",
    middleware: need("update:platform-business-application"),
    request: { params: widgetP, body: body(WidgetBody) },
    responses: { ...base, 200: jsonOk("Draft", VerDetail) },
  })
  router.use(honoPath(putWidget.path), requireAuth)
  router.openapi(putWidget, async (c) => {
    const p = c.req.valid("param")
    return handleResult({
      c,
      result: await svc.assignDraftWidget(
        db,
        c.get("platformAdmin"),
        p.applicationId,
        p.modeKey,
        p.widgetKey,
        c.req.valid("json"),
        getRequestContext(c)
      ),
      ...opts,
    })
  })

  const delWidget = createRoute({
    method: "delete",
    path: "/platform-business-applications/{applicationId}/draft/modes/{modeKey}/widgets/{widgetKey}",
    operationId: "platformBaUnassignDraftWidget",
    tags,
    summary: "Unassign a widget from a draft mode",
    middleware: need("update:platform-business-application"),
    request: { params: widgetP },
    responses: { ...base, 200: jsonOk("Draft", VerDetail) },
  })
  router.use(honoPath(delWidget.path), requireAuth)
  router.openapi(delWidget, async (c) => {
    const p = c.req.valid("param")
    return handleResult({
      c,
      result: await svc.unassignDraftWidget(
        db,
        c.get("platformAdmin"),
        p.applicationId,
        p.modeKey,
        p.widgetKey,
        getRequestContext(c)
      ),
      ...opts,
    })
  })

  const validate = createRoute({
    method: "post",
    path: "/platform-business-applications/{applicationId}/versions/{versionId}/validate",
    operationId: "platformBaValidateVersion",
    tags,
    summary: "Validate a version against the code catalog (no changes)",
    middleware: need("update:platform-business-application"),
    request: { params: verP },
    responses: { ...base, 200: jsonOk("Problems", Problems) },
  })
  router.use(honoPath(validate.path), requireAuth)
  router.openapi(validate, async (c) => {
    const p = c.req.valid("param")
    return handleResult({
      c,
      result: await svc.validateVersion(db, p.applicationId, p.versionId),
      ...opts,
    })
  })

  const publish = createRoute({
    method: "post",
    path: "/platform-business-applications/{applicationId}/versions/{versionId}/publish",
    operationId: "platformBaPublishVersion",
    tags,
    summary: "Publish a draft as the next immutable numbered version",
    middleware: need("publish:platform-business-application"),
    request: { params: verP, body: body(PlatformBaPublishSchema) },
    responses: { ...base, 200: jsonOk("Published", VerDetail) },
  })
  router.use(honoPath(publish.path), requireAuth)
  router.openapi(publish, async (c) => {
    const p = c.req.valid("param")
    return handleResult({
      c,
      result: await svc.publishVersion(
        db,
        c.get("platformAdmin"),
        p.applicationId,
        p.versionId,
        c.req.valid("json"),
        getRequestContext(c)
      ),
      ...opts,
    })
  })

  const retireVersion = createRoute({
    method: "post",
    path: "/platform-business-applications/{applicationId}/versions/{versionId}/retire",
    operationId: "platformBaRetireVersion",
    tags,
    summary: "Retire a published version",
    middleware: need("retire:platform-business-application"),
    request: { params: verP },
    responses: { ...base, 200: jsonOk("Retired", VerSummary) },
  })
  router.use(honoPath(retireVersion.path), requireAuth)
  router.openapi(retireVersion, async (c) => {
    const p = c.req.valid("param")
    return handleResult({
      c,
      result: await svc.retireVersion(
        db,
        c.get("platformAdmin"),
        p.applicationId,
        p.versionId,
        getRequestContext(c)
      ),
      ...opts,
    })
  })

  const revert = createRoute({
    method: "post",
    path: "/platform-business-applications/{applicationId}/versions/{versionId}/revert",
    operationId: "platformBaRevertVersion",
    tags,
    summary:
      "Clone an earlier published version into a new draft to publish next (SPEC 6.3)",
    middleware: need("publish:platform-business-application"),
    request: { params: verP, body: body(PlatformBaPublishSchema) },
    responses: { ...base, 200: jsonOk("Draft restored from the chosen version", VerSummary) },
  })
  router.use(honoPath(revert.path), requireAuth)
  router.openapi(revert, async (c) => {
    const p = c.req.valid("param")
    return handleResult({
      c,
      result: await svc.revertVersion(
        db,
        c.get("platformAdmin"),
        p.applicationId,
        p.versionId,
        c.req.valid("json"),
        getRequestContext(c)
      ),
      ...opts,
    })
  })

  /* ---------- organization assignments (#734) ---------- */
  const orgP = z.object({ organizationId: z.string().uuid() })
  const orgAppP = orgP.extend({ applicationId: z.string().uuid() })
  const AssignmentOne = z.object({ assignment: BaOrgAssignmentSummarySchema })

  const listAssignments = createRoute({
    method: "get",
    path: "/platform-organizations/{organizationId}/business-applications",
    operationId: "platformBaListOrgAssignments",
    tags,
    summary: "List an organization's Business Application assignments",
    middleware: need("read:platform-business-application"),
    request: { params: orgP },
    responses: {
      ...base,
      200: jsonOk("Assignments", BaOrgAssignmentListSchema),
    },
  })
  router.use(honoPath(listAssignments.path), requireAuth)
  router.openapi(listAssignments, async (c) =>
    handleResult({
      c,
      result: await assignSvc.listOrganizationAssignments(
        db,
        c.req.valid("param").organizationId
      ),
      ...opts,
    })
  )

  const setAssignment = createRoute({
    method: "put",
    path: "/platform-organizations/{organizationId}/business-applications/{applicationId}",
    operationId: "platformBaSetOrgAssignment",
    tags,
    summary:
      "Assign an application to an organization or move its pinned version",
    middleware: need("update:platform-business-application"),
    request: {
      params: orgAppP,
      body: body(PlatformBaOrgAssignmentUpsertSchema),
    },
    responses: { ...base, 200: jsonOk("Assigned", AssignmentOne) },
  })
  router.use(honoPath(setAssignment.path), requireAuth)
  router.openapi(setAssignment, async (c) => {
    const p = c.req.valid("param")
    return handleResult({
      c,
      result: await assignSvc.setOrganizationAssignment(
        db,
        c.get("platformAdmin"),
        p.organizationId,
        p.applicationId,
        c.req.valid("json"),
        getRequestContext(c)
      ),
      ...opts,
    })
  })

  const removeAssignment = createRoute({
    method: "delete",
    path: "/platform-organizations/{organizationId}/business-applications/{applicationId}",
    operationId: "platformBaRemoveOrgAssignment",
    tags,
    summary: "Remove an application from an organization (history is kept)",
    middleware: need("update:platform-business-application"),
    request: { params: orgAppP },
    responses: { ...base, 200: jsonOk("Removed", AssignmentOne) },
  })
  router.use(honoPath(removeAssignment.path), requireAuth)
  router.openapi(removeAssignment, async (c) => {
    const p = c.req.valid("param")
    return handleResult({
      c,
      result: await assignSvc.removeOrganizationAssignment(
        db,
        c.get("platformAdmin"),
        p.organizationId,
        p.applicationId,
        getRequestContext(c)
      ),
      ...opts,
    })
  })

  const setPrimary = createRoute({
    method: "post",
    path: "/platform-organizations/{organizationId}/business-applications/{applicationId}/primary",
    operationId: "platformBaSetOrgPrimary",
    tags,
    summary: "Make an assigned application the organization's primary",
    middleware: need("update:platform-business-application"),
    request: { params: orgAppP },
    responses: { ...base, 200: jsonOk("Primary set", AssignmentOne) },
  })
  router.use(honoPath(setPrimary.path), requireAuth)
  router.openapi(setPrimary, async (c) => {
    const p = c.req.valid("param")
    return handleResult({
      c,
      result: await assignSvc.setOrganizationPrimary(
        db,
        c.get("platformAdmin"),
        p.organizationId,
        p.applicationId,
        getRequestContext(c)
      ),
      ...opts,
    })
  })

  const rolloutPreview = createRoute({
    method: "get",
    path: "/platform-business-applications/{applicationId}/versions/{versionId}/rollout-preview",
    operationId: "platformBaRolloutPreview",
    tags,
    summary: "Preview which organizations would move to a published version",
    middleware: need("read:platform-business-application"),
    request: { params: verP },
    responses: { ...base, 200: jsonOk("Preview", BaRolloutPreviewSchema) },
  })
  router.use(honoPath(rolloutPreview.path), requireAuth)
  router.openapi(rolloutPreview, async (c) => {
    const p = c.req.valid("param")
    return handleResult({
      c,
      result: await rolloutSvc.previewRollout(db, p.applicationId, p.versionId),
      ...opts,
    })
  })

  const migrate = createRoute({
    method: "post",
    path: "/platform-business-applications/{applicationId}/versions/{versionId}/migrate",
    operationId: "platformBaMigrateRollout",
    tags,
    summary:
      "Move organizations' pins to a published version (dryRun reports only)",
    middleware: need("update:platform-business-application"),
    request: { params: verP, body: body(PlatformBaMigrateSchema) },
    responses: { ...base, 200: jsonOk("Migrated", BaMigrateResultSchema) },
  })
  router.use(honoPath(migrate.path), requireAuth)
  router.openapi(migrate, async (c) => {
    const p = c.req.valid("param")
    return handleResult({
      c,
      result: await rolloutSvc.migrateRollout(
        db,
        c.get("platformAdmin"),
        p.applicationId,
        p.versionId,
        c.req.valid("json"),
        getRequestContext(c)
      ),
      ...opts,
    })
  })

  const rollback = createRoute({
    method: "post",
    path: "/platform-organizations/{organizationId}/business-applications/{applicationId}/rollback",
    operationId: "platformBaRollbackOrgPin",
    tags,
    summary: "Re-pin an assignment to its previous published version",
    middleware: need("update:platform-business-application"),
    request: { params: orgAppP },
    responses: { ...base, 200: jsonOk("Rolled back", AssignmentOne) },
  })
  router.use(honoPath(rollback.path), requireAuth)
  router.openapi(rollback, async (c) => {
    const p = c.req.valid("param")
    return handleResult({
      c,
      result: await rolloutSvc.rollbackOrganizationPin(
        db,
        c.get("platformAdmin"),
        p.organizationId,
        p.applicationId,
        getRequestContext(c)
      ),
      ...opts,
    })
  })

  return router
}

export const platformBusinessApplicationRoutes =
  createPlatformBusinessApplicationRoutes({
    db: defaultDb,
    requireAuth: createRequirePlatformAuth(defaultDb),
  })
