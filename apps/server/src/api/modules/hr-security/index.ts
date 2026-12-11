// Public API of the hr-security module. Other modules import only from here.
export {
  auditSensitiveRead,
  type SensitiveReadAuditInput,
  type SensitiveReadSurface,
} from "./sensitive-read-audit.js"
