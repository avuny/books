import type { MiddlewareHandler } from "hono"
import type {
  CertificationService,
  CourseService,
  EnrollmentService,
  TrainingSessionService,
} from "../training.types.js"

export interface RouteDeps {
  courses: CourseService
  sessions: TrainingSessionService
  enrollments: EnrollmentService
  certifications: CertificationService
  requireAuth: MiddlewareHandler
}
