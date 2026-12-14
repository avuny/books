import { createOpenAPIRouter } from "@avuny/hono"
import createGetNavigationRoute from "./get-navigation.route.js"

export const navigationRoutes = createOpenAPIRouter()

navigationRoutes.route("/", createGetNavigationRoute())
