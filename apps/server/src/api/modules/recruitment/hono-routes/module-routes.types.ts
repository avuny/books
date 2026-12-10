import type { MiddlewareHandler } from "hono"
import type {
  ApplicantService,
  ApplicationService,
  InterviewService,
  JobOpeningService,
  OfferService,
} from "../recruitment.types.js"

export interface RouteDeps {
  jobOpenings: JobOpeningService
  applicants: ApplicantService
  applications: ApplicationService
  interviews: InterviewService
  offers: OfferService
  requireAuth: MiddlewareHandler
}
