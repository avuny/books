import { createFileRoute } from "@tanstack/react-router"

import { AuditLog } from "@/features/platform-audit-module"

export const Route = createFileRoute("/_authed/audit/")({
  component: AuditLog,
})
