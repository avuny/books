import type { MiddlewareHandler } from "hono"
import type {
  GoalService,
  ReviewCycleService,
  ReviewService,
} from "../performance.types.js"

export interface RouteDeps {
  goals: GoalService
  cycles: ReviewCycleService
  reviews: ReviewService
  requireAuth: MiddlewareHandler
}
