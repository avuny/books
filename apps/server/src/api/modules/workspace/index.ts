export {
  createWorkspaceService,
  createPermissionResolverWorkspaceGate,
  workspaceEntitlementSource,
  workspaceService,
  type WorkspaceService,
  type WorkspacePermissionGate,
  type WorkspaceEntitlementSource,
  type WorkspaceSubject,
  type GetWorkspaceInput,
} from "./workspace.service.js"
export {
  createWorkspaceRepository,
  type WorkspaceRepository,
} from "./workspace.repository.js"
export { assembleAssignedApplications } from "./workspace.assemble.js"
export { workspaceRoutes } from "./hono-routes/index.js"
