import { describe, expect, it } from "vitest"

import {
  canChangeMemberRoles,
  canTransferOwnershipTo,
  getMemberStatus,
  heldRolesFirst,
  sameRoleIds,
  toggleRoleId,
} from "./member-helpers"

describe("getMemberStatus", () => {
  it("maps isActive to a status", () => {
    expect(getMemberStatus({ isActive: true })).toBe("active")
    expect(getMemberStatus({ isActive: false })).toBe("inactive")
  })
})

describe("canTransferOwnershipTo", () => {
  it("only allows an active member", () => {
    expect(canTransferOwnershipTo({ isActive: true })).toBe(true)
    expect(canTransferOwnershipTo({ isActive: false })).toBe(false)
  })
})

describe("canChangeMemberRoles", () => {
  it("only allows an active member", () => {
    expect(canChangeMemberRoles({ isActive: true })).toBe(true)
    expect(canChangeMemberRoles({ isActive: false })).toBe(false)
  })
})

describe("toggleRoleId", () => {
  it("adds a missing role and removes a held one", () => {
    expect(toggleRoleId(["a"], "b")).toEqual(["a", "b"])
    expect(toggleRoleId(["a", "b"], "a")).toEqual(["b"])
    expect(toggleRoleId([], "a")).toEqual(["a"])
  })
})

describe("heldRolesFirst", () => {
  it("puts held roles first, keeping server order inside each group", () => {
    const roles = [{ id: "a" }, { id: "b" }, { id: "c" }, { id: "d" }]
    expect(heldRolesFirst(roles, ["d", "b"]).map((r) => r.id)).toEqual([
      "b",
      "d",
      "a",
      "c",
    ])
    expect(heldRolesFirst(roles, []).map((r) => r.id)).toEqual([
      "a",
      "b",
      "c",
      "d",
    ])
  })
})

describe("sameRoleIds", () => {
  it("compares sets regardless of order", () => {
    expect(sameRoleIds(["a", "b"], ["b", "a"])).toBe(true)
    expect(sameRoleIds(["a"], ["a", "b"])).toBe(false)
    expect(sameRoleIds([], [])).toBe(true)
  })
})
