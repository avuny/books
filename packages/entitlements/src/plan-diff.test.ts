import { describe, expect, it } from "vitest"
import {
  diffVersions,
  hasLoss,
  mergeGenerous,
  type KeyInfoMap,
} from "./plan-diff.js"

const keys: KeyInfoMap = new Map([
  ["module.sales", { kind: "bool", enumValues: [], defaultValue: false }],
  ["module.inventory", { kind: "bool", enumValues: [], defaultValue: false }],
  [
    "feature.support",
    {
      kind: "enum",
      enumValues: ["community", "email", "priority"],
      defaultValue: "community",
    },
  ],
  ["limit.members", { kind: "limit", enumValues: [], defaultValue: 1 }],
])

describe("diffVersions", () => {
  it("classifies gains and losses per key kind", () => {
    const changes = diffVersions(
      { "module.sales": true, "limit.members": 5, "feature.support": "email" },
      {
        "module.inventory": true,
        "limit.members": 10,
        "feature.support": "community",
      },
      keys
    )
    expect(changes).toEqual([
      {
        key: "feature.support",
        kind: "loss",
        before: "email",
        after: "community",
      },
      { key: "limit.members", kind: "gain", before: 5, after: 10 },
      { key: "module.inventory", kind: "gain", before: false, after: true },
      { key: "module.sales", kind: "loss", before: true, after: false },
    ])
    expect(hasLoss(changes)).toBe(true)
  })

  it("treats -1 as unlimited and missing keys as the default", () => {
    expect(
      diffVersions({ "limit.members": 50 }, { "limit.members": -1 }, keys)[0]!
        .kind
    ).toBe("gain")
    expect(diffVersions({ "limit.members": -1 }, {}, keys)[0]!.kind).toBe(
      "loss"
    )
    expect(diffVersions({}, { "limit.members": 1 }, keys)).toEqual([])
    expect(diffVersions({ "module.sales": false }, {}, keys)).toEqual([])
  })
})

describe("mergeGenerous", () => {
  it("keeps additions and holds back removals", () => {
    expect(
      mergeGenerous(
        {
          "module.sales": true,
          "limit.members": 5,
          "feature.support": "email",
        },
        {
          "module.inventory": true,
          "limit.members": 10,
          "feature.support": "community",
        },
        keys
      )
    ).toEqual({
      "module.sales": true,
      "module.inventory": true,
      "limit.members": 10,
      "feature.support": "email",
    })
  })

  it("is the pending version when nothing is lost", () => {
    const pending = { "module.sales": true, "limit.members": 20 }
    expect(mergeGenerous({ "limit.members": 5 }, pending, keys)).toEqual(
      pending
    )
  })
})
