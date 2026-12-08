import { createOpenAPIRouter } from "@avuny/hono"
import createGetWorkspaceRoute from "./get-workspace.route.js"

export const workspaceRoutes = createOpenAPIRouter()

workspaceRoutes.route("/", createGetWorkspaceRoute())
