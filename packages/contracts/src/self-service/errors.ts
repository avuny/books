export const SelfServiceErrorCode = {
  HR_SELF_EMPLOYEE_NOT_LINKED: "HR_SELF_EMPLOYEE_NOT_LINKED",
  HR_SELF_FORBIDDEN: "HR_SELF_FORBIDDEN",
  HR_SELF_MODULE_DISABLED: "HR_SELF_MODULE_DISABLED",
  HR_SELF_PROFILE_CHANGE_REQUEST_NOT_FOUND:
    "HR_SELF_PROFILE_CHANGE_REQUEST_NOT_FOUND",
  HR_SELF_PROFILE_CHANGE_REQUEST_INVALID_STATE:
    "HR_SELF_PROFILE_CHANGE_REQUEST_INVALID_STATE",
  HR_SELF_PROFILE_CHANGE_REQUEST_ALREADY_DECIDED:
    "HR_SELF_PROFILE_CHANGE_REQUEST_ALREADY_DECIDED",
  HR_SELF_SELF_DECISION: "HR_SELF_SELF_DECISION",
} as const

export type SelfServiceErrorCode =
  (typeof SelfServiceErrorCode)[keyof typeof SelfServiceErrorCode]

// Intended HTTP statuses (applied by the server error map, leave precedent):
// 404 HR_SELF_EMPLOYEE_NOT_LINKED, HR_SELF_PROFILE_CHANGE_REQUEST_NOT_FOUND
// 403 HR_SELF_FORBIDDEN, HR_SELF_MODULE_DISABLED, HR_SELF_SELF_DECISION
// 409 HR_SELF_PROFILE_CHANGE_REQUEST_INVALID_STATE,
//     HR_SELF_PROFILE_CHANGE_REQUEST_ALREADY_DECIDED
// (ROLE_PERMISSION_DENIED stays separate: the permission layer's own code.
// MODULE_NOT_ENABLED stays separate too: it is the platform's stable
// module-off code (FEATURES-SPEC §9), raised by the route gate when
// `hr_self_service` itself is off; HR_SELF_MODULE_DISABLED is the
// resource-level code the service raises for its own writes, mirroring
// the expenses *_MODULE_DISABLED convention. HR_SELF_EMPLOYEE_NOT_LINKED
// is raised by writes without a linked employee (request_change,
// clock-in, leave-request create, D-SS-4); GET /me without a link is
// NOT an error — it returns 200 with `linked: false`, `employee: null`
// and `sections: []` (SPEC AC3). HR_SELF_FORBIDDEN is the module-level
// scope denial (e.g. reading another employee's request by id guessing,
// AC1, or acting on a request outside the caller's scope); ordinary
// permission denial is ROLE_PERMISSION_DENIED. *_INVALID_STATE is the
// generic bad-transition code (e.g. deciding a DRAFT request);
// *_ALREADY_DECIDED is the specific decide-twice code, mirroring
// HR_LEAVE_REQUEST_ALREADY_DECIDED. HR_SELF_SELF_DECISION is the
// requester-ne-decider rule (H12, D-SS-1): the HR approver who filed a
// request cannot decide it. One *_MODULE_DISABLED per registry resource
// (org-structure precedent): hr_self.)
