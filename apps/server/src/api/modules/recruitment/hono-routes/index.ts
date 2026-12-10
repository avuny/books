import { createOpenAPIRouter } from "@avuny/hono"
import { requireAuth } from "../../auth/index.js"
import {
  getApplicantService,
  getApplicationService,
  getInterviewService,
  getJobOpeningService,
  getOfferService,
} from "../deps.js"
import type { RouteDeps } from "./module-routes.types.js"
import { createJobOpeningRoute } from "./create-job-opening.route.js"
import { listJobOpeningsRoute } from "./list-job-openings.route.js"
import { getJobOpeningRoute } from "./get-job-opening.route.js"
import { updateJobOpeningRoute } from "./update-job-opening.route.js"
import { deleteJobOpeningRoute } from "./delete-job-opening.route.js"
import { openJobOpeningRoute } from "./open-job-opening.route.js"
import { holdJobOpeningRoute } from "./hold-job-opening.route.js"
import { fillJobOpeningRoute } from "./fill-job-opening.route.js"
import { closeJobOpeningRoute } from "./close-job-opening.route.js"
import { listOpeningApplicationsRoute } from "./list-opening-applications.route.js"
import { createApplicantRoute } from "./create-applicant.route.js"
import { listApplicantsRoute } from "./list-applicants.route.js"
import { getApplicantRoute } from "./get-applicant.route.js"
import { updateApplicantRoute } from "./update-applicant.route.js"
import { deleteApplicantRoute } from "./delete-applicant.route.js"
import { withdrawApplicantConsentRoute } from "./withdraw-applicant-consent.route.js"
import { createApplicationRoute } from "./create-application.route.js"
import { listApplicationsRoute } from "./list-applications.route.js"
import { getApplicationRoute } from "./get-application.route.js"
import { moveApplicationRoute } from "./move-application.route.js"
import { hireApplicationRoute } from "./hire-application.route.js"
import { deleteApplicationRoute } from "./delete-application.route.js"
import { createInterviewRoute } from "./create-interview.route.js"
import { listInterviewsRoute } from "./list-interviews.route.js"
import { getInterviewRoute } from "./get-interview.route.js"
import { updateInterviewRoute } from "./update-interview.route.js"
import { deleteInterviewRoute } from "./delete-interview.route.js"
import { submitInterviewFeedbackRoute } from "./submit-interview-feedback.route.js"
import { listInterviewFeedbackRoute } from "./list-interview-feedback.route.js"
import { createOfferRoute } from "./create-offer.route.js"
import { listOffersRoute } from "./list-offers.route.js"
import { getOfferRoute } from "./get-offer.route.js"
import { updateOfferRoute } from "./update-offer.route.js"
import { deleteOfferRoute } from "./delete-offer.route.js"
import { approveOfferRoute } from "./approve-offer.route.js"
import { recordOfferOutcomeRoute } from "./record-offer-outcome.route.js"

export const createRecruitmentRoutes = (deps: RouteDeps) => {
  const router = createOpenAPIRouter()

  router.route("/", createJobOpeningRoute(deps))
  router.route("/", listJobOpeningsRoute(deps))
  router.route("/", getJobOpeningRoute(deps))
  router.route("/", updateJobOpeningRoute(deps))
  router.route("/", deleteJobOpeningRoute(deps))
  router.route("/", openJobOpeningRoute(deps))
  router.route("/", holdJobOpeningRoute(deps))
  router.route("/", fillJobOpeningRoute(deps))
  router.route("/", closeJobOpeningRoute(deps))
  router.route("/", listOpeningApplicationsRoute(deps))
  router.route("/", createApplicantRoute(deps))
  router.route("/", listApplicantsRoute(deps))
  router.route("/", getApplicantRoute(deps))
  router.route("/", updateApplicantRoute(deps))
  router.route("/", deleteApplicantRoute(deps))
  router.route("/", withdrawApplicantConsentRoute(deps))
  router.route("/", createApplicationRoute(deps))
  router.route("/", listApplicationsRoute(deps))
  router.route("/", getApplicationRoute(deps))
  router.route("/", moveApplicationRoute(deps))
  router.route("/", hireApplicationRoute(deps))
  router.route("/", deleteApplicationRoute(deps))
  router.route("/", createInterviewRoute(deps))
  router.route("/", listInterviewsRoute(deps))
  router.route("/", getInterviewRoute(deps))
  router.route("/", updateInterviewRoute(deps))
  router.route("/", deleteInterviewRoute(deps))
  router.route("/", submitInterviewFeedbackRoute(deps))
  router.route("/", listInterviewFeedbackRoute(deps))
  router.route("/", createOfferRoute(deps))
  router.route("/", listOffersRoute(deps))
  router.route("/", getOfferRoute(deps))
  router.route("/", updateOfferRoute(deps))
  router.route("/", deleteOfferRoute(deps))
  router.route("/", approveOfferRoute(deps))
  router.route("/", recordOfferOutcomeRoute(deps))

  return router
}

export const recruitmentRoutes = createRecruitmentRoutes({
  jobOpenings: getJobOpeningService(),
  applicants: getApplicantService(),
  applications: getApplicationService(),
  interviews: getInterviewService(),
  offers: getOfferService(),
  requireAuth,
})

export default recruitmentRoutes
