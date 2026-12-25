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
   * One code for four refusals, and one sentence that names all three rules behind them: assigning a
   * role whose permissions the actor lacks, assigning any role to themselves, writing a role's
   * contents beyond what they hold, and rewriting a role they hold (#2136, #2158, #2163).
   *
   * The first sentence here answered only the granting case. It was true for two of the four paths
   * and described the opposite of the third: a person removing a DENY from a role they hold, or
   * renaming it, does already hold the permissions in question - they are taking access away, not
   * granting it (#2166 review). The sentence now names each rule, so it is true whichever refusal
   * the person met, and the client still learns one code for the one 403.
   */
  ROLE_ESCALATION_NOT_ALLOWED: {
    statusCode: 403,
    responseMessage: "You cannot grant permissions you do not hold, assign a role to yourself, or change a role you hold yourself",
  },
} as const satisfies Record<RoleErrorCode, ErrorMeta>
