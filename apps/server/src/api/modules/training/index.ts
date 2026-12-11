/**
 * Training module barrel (HR 11, #475): hono routes (25 endpoints
 * under `/organizations/{orgId}/hr/training/...` and
 * `/organizations/{orgId}/hr/certifications/...`, mounted at
 * `/training` by the route codegen from the `trainingRoutes` export
 * below), services, repositories, rules, canDisable, module facts,
 * deps singletons and testing fakes.
 */
export {
  trainingRoutes,
  createTrainingRoutes,
} from "./hono-routes/index.js"
export {
  TrainingErrorCode,
  courseErrorsHttpMap,
  trainingSessionErrorsHttpMap,
  enrollmentErrorsHttpMap,
  certificationErrorsHttpMap,
  certificationReminderErrorsHttpMap,
  trainingErrorsHttpMap,
} from "./training.errors.js"
export { trainingErrorMap } from "./training.error-map.js"
export { TRAINING_PERMISSIONS } from "./training.permissions.js"
export { createCourseService } from "./course.service.js"
export { createTrainingSessionService } from "./session.service.js"
export { createEnrollmentService } from "./enrollment.service.js"
export {
  createCertificationService,
  CERTIFICATION_REMINDER_BATCH_LIMIT,
} from "./certification.service.js"
export { createCourseRepository } from "./course.repository.js"
export { createTrainingSessionRepository } from "./session.repository.js"
export { createEnrollmentRepository } from "./enrollment.repository.js"
export {
  createCertificationRepository,
  createCertificationReminderRepository,
} from "./certification.repository.js"
export { trainingRules } from "./training.rules.js"
export { canDisableTraining } from "./training.can-disable.js"
export { trainingModuleFacts } from "./training.module-facts.js"
export {
  courseService,
  getCourseService,
  trainingSessionService,
  getTrainingSessionService,
  enrollmentService,
  getEnrollmentService,
  certificationService,
  getCertificationService,
  courseRepository,
  getCourseRepository,
  trainingSessionRepository,
  getTrainingSessionRepository,
  enrollmentRepository,
  getEnrollmentRepository,
  certificationRepository,
  getCertificationRepository,
  certificationReminderRepository,
  getCertificationReminderRepository,
  getTrainingCanDisable,
} from "./deps.js"
export {
  createFakeCourseRepository,
  createFakeTrainingSessionRepository,
  createFakeEnrollmentRepository,
  createFakeCertificationRepository,
  createFakeCertificationReminderRepository,
  createFakeTrainingDeps,
  makeCourseRow,
  makeTrainingSessionRow,
  makeEnrollmentRow,
  makeCertificationRow,
  makeCertificationReminderRow,
  FakeActivityLog,
  FakePermissionChecker,
  FakeModuleGate,
  FakeEmployeePort,
  FakeOrganizationPort,
  FakeSettingsPort,
  FakeScopeResolver,
  FakeClock,
  TRAINING_TEST_NOW,
} from "./testing.js"
export type {
  CourseService,
  TrainingSessionService,
  EnrollmentService,
  CertificationService,
  TrainingServiceDeps,
  CourseRepository,
  TrainingSessionRepository,
  EnrollmentRepository,
  CertificationRepository,
  CertificationReminderRepository,
  PermissionChecker,
  ModuleGate,
  EmployeePort,
  OrganizationPort,
  TrainingSettingsPort,
  TrainingScope,
  TrainingScopeResolver,
  Clock,
  CanDisableResult,
  CanDisableBlocker,
  ActivityLog,
  ActivityLogEntry,
} from "./training.types.js"
export type { FakeTrainingDeps, FakeEmployee, SpecResult } from "./testing.js"
export type { CourseListFilters, CoursePatch } from "./course.repository.js"
export type {
  TrainingSessionListFilters,
  TrainingSessionPatch,
} from "./session.repository.js"
export type {
  EnrollmentListFilters,
  EnrollmentPatch,
} from "./enrollment.repository.js"
export type {
  CertificationListFilters,
  CertificationPatch,
  CertificationReminderListFilters,
} from "./certification.repository.js"
