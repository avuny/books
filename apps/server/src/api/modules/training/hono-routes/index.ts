import { createOpenAPIRouter } from "@avuny/hono"
import { requireAuth } from "../../auth/index.js"
import {
  getCertificationService,
  getCourseService,
  getEnrollmentService,
  getTrainingSessionService,
} from "../deps.js"
import type { RouteDeps } from "./module-routes.types.js"
import { listTrainingCoursesRoute } from "./list-training-courses.route.js"
import { createTrainingCourseRoute } from "./create-training-course.route.js"
import { listMandatoryTrainingGapsRoute } from "./list-mandatory-training-gaps.route.js"
import { getTrainingCourseRoute } from "./get-training-course.route.js"
import { updateTrainingCourseRoute } from "./update-training-course.route.js"
import { deleteTrainingCourseRoute } from "./delete-training-course.route.js"
import { listTrainingSessionsRoute } from "./list-training-sessions.route.js"
import { createTrainingSessionRoute } from "./create-training-session.route.js"
import { getTrainingSessionRoute } from "./get-training-session.route.js"
import { updateTrainingSessionRoute } from "./update-training-session.route.js"
import { deleteTrainingSessionRoute } from "./delete-training-session.route.js"
import { listTrainingEnrollmentsRoute } from "./list-training-enrollments.route.js"
import { createTrainingEnrollmentRoute } from "./create-training-enrollment.route.js"
import { getTrainingEnrollmentRoute } from "./get-training-enrollment.route.js"
import { updateTrainingEnrollmentRoute } from "./update-training-enrollment.route.js"
import { deleteTrainingEnrollmentRoute } from "./delete-training-enrollment.route.js"
import { listHrCertificationsRoute } from "./list-hr-certifications.route.js"
import { createHrCertificationRoute } from "./create-hr-certification.route.js"
import { listMyCertificatesRoute } from "./list-my-certificates.route.js"
import { listExpiringCertificationsRoute } from "./list-expiring-certifications.route.js"
import { listCertificationRemindersRoute } from "./list-certification-reminders.route.js"
import { runCertificationRemindersRoute } from "./run-certification-reminders.route.js"
import { getHrCertificationRoute } from "./get-hr-certification.route.js"
import { updateHrCertificationRoute } from "./update-hr-certification.route.js"
import { deleteHrCertificationRoute } from "./delete-hr-certification.route.js"

export const createTrainingRoutes = (deps: RouteDeps) => {
  const router = createOpenAPIRouter()

  router.route("/", listTrainingCoursesRoute(deps))
  router.route("/", createTrainingCourseRoute(deps))
  // mandatory-gaps is a static segment beside the courses
  // collection; it registers before the {courseId} routes.
  router.route("/", listMandatoryTrainingGapsRoute(deps))
  router.route("/", getTrainingCourseRoute(deps))
  router.route("/", updateTrainingCourseRoute(deps))
  router.route("/", deleteTrainingCourseRoute(deps))
  router.route("/", listTrainingSessionsRoute(deps))
  router.route("/", createTrainingSessionRoute(deps))
  router.route("/", getTrainingSessionRoute(deps))
  router.route("/", updateTrainingSessionRoute(deps))
  router.route("/", deleteTrainingSessionRoute(deps))
  router.route("/", listTrainingEnrollmentsRoute(deps))
  router.route("/", createTrainingEnrollmentRoute(deps))
  router.route("/", getTrainingEnrollmentRoute(deps))
  router.route("/", updateTrainingEnrollmentRoute(deps))
  router.route("/", deleteTrainingEnrollmentRoute(deps))
  router.route("/", listHrCertificationsRoute(deps))
  router.route("/", createHrCertificationRoute(deps))
  // my-certificates / expiring / reminders are static segments under
  // the certifications collection: they must register BEFORE
  // getHrCertification, or /{certificationId} would swallow them
  // (performance my-goals precedent; the int test proves the ordering).
  router.route("/", listMyCertificatesRoute(deps))
  router.route("/", listExpiringCertificationsRoute(deps))
  router.route("/", listCertificationRemindersRoute(deps))
  router.route("/", runCertificationRemindersRoute(deps))
  router.route("/", getHrCertificationRoute(deps))
  router.route("/", updateHrCertificationRoute(deps))
  router.route("/", deleteHrCertificationRoute(deps))

  return router
}

export const trainingRoutes = createTrainingRoutes({
  courses: getCourseService(),
  sessions: getTrainingSessionService(),
  enrollments: getEnrollmentService(),
  certifications: getCertificationService(),
  requireAuth,
})

export default trainingRoutes
