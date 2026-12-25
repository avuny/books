import { RoleErrorCode } from "@avuny/contracts"
import type { ErrorMeta } from "@avuny/utils"

export { RoleErrorCode }

export const roleErrorsHttpMap = {
  ROLE_NOT_FOUND: { statusCode: 404, responseMessage: "Role not found" },
  ROLE_PERMISSION_DENIED: {
    statusCode: 403,
    responseMessage: "You do not have permission to perform this action",
  },
  ROLE_NAME_TAKEN: {
    statusCode: 409,
    responseMessage: "A role with this name already exists",
  },
  ROLE_SYSTEM_READONLY: {
    statusCode: 409,
    responseMessage: "System roles cannot be changed or deleted",
  },
  ROLE_IN_USE: {
    statusCode: 409,
    responseMessage: "This role is still assigned to members",
  },
  ROLE_FEATURE_NOT_AVAILABLE: {
    statusCode: 403,
    responseMessage: "Custom roles are not available on your plan",
  },
  ROLE_INVALID_PERMISSION: {
    statusCode: 422,
    responseMessage: "One of the permissions is not valid",
  },
  ROLE_MEMBER_NOT_FOUND: { statusCode: 404, responseMessage: "Member not found" },
  ROLE_MEMBER_NOT_ASSIGNABLE: {
    statusCode: 409,
    responseMessage: "Roles can only be assigned to active managed members",
  },
  /**
   * One code, one sentence, because the same rule is behind four refusals: assigning a role whose
   * permissions the actor lacks, assigning one to themselves, writing a role's contents with
   * permissions they do not hold, and rewriting a role they hold (#2136, #2158, #2163). The sentence
   * is action-neutral so it is true for all four - an assign-only sentence was answering a person
   * who was writing a role's contents (#2163). Splitting the code per action would make every client
   * learn a second code to render the same refusal, so the sentence carries the generality instead.
   */
  ROLE_ESCALATION_NOT_ALLOWED: {
    statusCode: 403,
    responseMessage: "You can only grant permissions you already have",
  },
} as const satisfies Record<RoleErrorCode, ErrorMeta>
