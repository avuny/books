import { expect, test } from "../fixtures.ts"
import {
  acceptInvitation,
  createOrganization,
  getViewerRoleId,
  inviteMember,
  registerAccount,
  uniqueId,
} from "../support/api.ts"
import { copy } from "../support/copy.ts"
import { API_URL } from "../support/env.ts"

const t = copy("organization-user")

type Member = {
  id: string
  username: string
  primaryIdentifier: { type: string; value: string } | null
}

type Role = { id: string; name: string }

async function getJson<T>(
  request: import("@playwright/test").APIRequestContext,
  token: string,
  path: string
): Promise<T> {
  const res = await request.get(`${API_URL}/api${path}`, {
    headers: { authorization: `Bearer ${token}` },
  })
  expect(res.status(), `GET ${path}`).toBe(200)
  return ((await res.json()) as { data: T }).data
}

test.describe("member roles (real browser, real API, real database)", () => {
  test("the owner changes a member's roles from the Members row, and saving replaces the set", async ({
    signedInPage: page,
    account,
    request,
  }) => {
    const org = await createOrganization(request, account)
    const viewerRoleId = await getViewerRoleId(request, account, org.id)
    const identifier = `e2e-roles-${uniqueId()}@example.com`
    const invitee = await registerAccount(request, identifier)
    const invitation = await inviteMember(
      request,
      account,
      org.id,
      identifier,
      viewerRoleId
    )
    await acceptInvitation(request, invitee, invitation.id)

    const members = await getJson<{ items: Member[] }>(
      request,
      account.accessToken,
      `/organization-users/organizations/${org.id}/members?pageSize=100`
    )
    const member = members.items.find(
      (item) => item.primaryIdentifier?.value === identifier
    )
    if (!member) throw new Error(`no member row for ${identifier}`)

    const roles = await getJson<{ items: Role[] }>(
      request,
      account.accessToken,
      `/roles/organizations/${org.id}/roles?pageSize=100`
    )
    const addedRole = roles.items.find((role) => role.id !== viewerRoleId)
    if (!addedRole) throw new Error("no second role to assign")

    const openRolesDialog = async () => {
      await page
        .getByRole("button", {
          name: t("table.actionsFor").replace("{name}", member.username),
          exact: true,
        })
        .filter({ visible: true })
        .first()
        .click()
      await page
        .getByRole("menuitem", { name: t("actions.changeRoles"), exact: true })
        .click()
      const dialog = page.getByRole("dialog")
      await expect(dialog).toBeVisible()
      await expect(
        dialog.getByText(t("roles.title"), { exact: true }).first()
      ).toBeVisible()
      return dialog
    }

    await page.goto(`/organization/${org.id}/users`)
    await expect(
      page.getByRole("heading", { level: 1, name: t("list.title") })
    ).toBeVisible()

    // The invite role is the starting set, checked; adding one more and saving
    // leaves the member holding both.
    let dialog = await openRolesDialog()
    const viewerBox = dialog.getByRole("checkbox", { name: /Viewer/ })
    const addedBox = dialog.getByRole("checkbox", {
      name: new RegExp(addedRole.name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")),
    })
    await expect(viewerBox).toBeChecked()
    await expect(addedBox).not.toBeChecked()
    await addedBox.click()
    await dialog
      .getByRole("button", { name: t("roles.submitLabel"), exact: true })
      .click()
    await expect(dialog).toBeHidden()

    let held = await getJson<{ roles: Role[] }>(
      request,
      account.accessToken,
      `/roles/organizations/${org.id}/members/${member.id}/roles`
    )
    expect(held.roles.map((role) => role.id).sort()).toEqual(
      [viewerRoleId, addedRole.id].sort()
    )

    // Saving replaces rather than merges: unchecking Viewer removes it.
    dialog = await openRolesDialog()
    await expect(
      dialog.getByRole("checkbox", { name: /Viewer/ })
    ).toBeChecked()
    await dialog.getByRole("checkbox", { name: /Viewer/ }).click()
    await dialog
      .getByRole("button", { name: t("roles.submitLabel"), exact: true })
      .click()
    await expect(dialog).toBeHidden()

    held = await getJson<{ roles: Role[] }>(
      request,
      account.accessToken,
      `/roles/organizations/${org.id}/members/${member.id}/roles`
    )
    expect(held.roles.map((role) => role.id)).toEqual([addedRole.id])
  })
})
