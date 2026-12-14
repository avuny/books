import type { APIRequestContext } from "@playwright/test"
import { uniqueId, type Account } from "./api.ts"
import { API_URL } from "./env.ts"

/**
 * Arrange helper for the role-editor captures (#735 step b, item 6).
 *
 * The Mode Access section only has rows when the organization has modes, and the capture
 * organization is entitled to every module (the e2e top plan), so the roles it offers come from
 * that entitlement rather than from a seeded application. What the seed adds is a role to edit: the
 * create dialog needs nothing, the update dialog needs a role that already exists and carries one
 * ordinary statement, so the picture shows the section beside a real permission list rather than an
 * empty form.
 */

interface Envelope<T> {
  success: boolean
  data: T
}

export interface RoleDialogSeed {
  roleId: string
  roleName: string
}

export async function seedRoleForDialog(
  request: APIRequestContext,
  account: Account,
  orgId: string
): Promise<RoleDialogSeed> {
  const roleName = `Capture role ${uniqueId()}`
  const res = await request.fetch(`${API_URL}/api/roles/organizations/${orgId}/roles`, {
    method: "POST",
    data: {
      name: roleName,
      description: "Seeded for the Mode Access capture (#735).",
      permissions: [
        { effect: "allow", resource: "warehouse", action: "read", resourceId: "*" },
      ],
    },
    headers: { authorization: `Bearer ${account.accessToken}` },
  })
  const body = (await res.json()) as Envelope<{ id: string }>
  if (!res.ok() || !body.success) {
    throw new Error(
      `POST roles failed: ${res.status()} ${JSON.stringify(body)}`
    )
  }
  return { roleId: body.data.id, roleName }
}

/**
 * The id of a global system role in this organization (#735 item 9).
 *
 * The system roles exist in every organization by seed, and the role editor shows them like any
 * other, so the only thing a capture needs is one id to open the dialog with. Returns the first
 * system role the list offers, and fails loudly rather than photographing a custom role by mistake.
 */
export async function findSystemRole(
  request: APIRequestContext,
  account: Account,
  orgId: string
): Promise<string> {
  const res = await request.fetch(
    `${API_URL}/api/roles/organizations/${orgId}/roles?scope=system&pageSize=50`,
    { headers: { authorization: `Bearer ${account.accessToken}` } }
  )
  const body = (await res.json()) as Envelope<{
    items: { id: string; isSystem: boolean; name: string }[]
  }>
  if (!res.ok() || !body.success) {
    throw new Error(`GET roles failed: ${res.status()} ${JSON.stringify(body)}`)
  }
  const system = body.data.items.find((role) => role.isSystem)
  if (!system) throw new Error("this organization offers no system role to photograph")
  return system.id
}
