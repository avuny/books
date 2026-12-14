import type { PermissionKey } from "@avuny/contracts"

export const EMPLOYEE_PERMISSIONS = {
  LIST: "list:employee",
  CREATE: "create:employee",
  READ: "read:employee",
  UPDATE: "update:employee",
  DELETE: "delete:employee",
  READ_SENSITIVE: "read_sensitive:employee",
  TERMINATE: "terminate:employee",
} as const satisfies Record<string, PermissionKey>
