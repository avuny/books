import { readFileSync } from "node:fs"
import { dirname, resolve } from "node:path"
import { fileURLToPath } from "node:url"
import { describe, expect, it } from "vitest"
import {
  renderSyncConfigYaml,
  SYNC_POWERSYNC_STREAM_DEFINITIONS,
} from "../sync.powersync.js"

const here = dirname(fileURLToPath(import.meta.url))
const yamlPath = resolve(here, "../sync-config.yaml")

describe("PowerSync streams (Edition 3)", () => {
  it("defines exactly the four streams the token response advertises", () => {
    expect(SYNC_POWERSYNC_STREAM_DEFINITIONS.map((d) => d.name)).toEqual([
      "sync_reference",
      "sync_sales_orders",
      "sync_documents",
      "sync_stock",
    ])
  })

  it("filters every stream on org_id = auth.parameter('org_id') first, with no legacy :org_id", () => {
    for (const def of SYNC_POWERSYNC_STREAM_DEFINITIONS) {
      expect(def.query).not.toContain(":org_id")
      expect(def.query).not.toContain(":user_id")
      expect(def.query).not.toContain("subscription.parameter(")
      for (const statement of def.query.split(";\n")) {
        expect(statement).toContain("auth.parameter('org_id')")
      }
    }
  })

  it("renders sync-config.yaml byte-for-byte from the TS definitions (no drift)", () => {
    const committed = readFileSync(yamlPath, "utf8")
    expect(committed).toBe(renderSyncConfigYaml())
  })

  it("renders edition 3 with auto_subscribe on every stream", () => {
    const yaml = renderSyncConfigYaml()
    expect(yaml).toContain("edition: 3")
    for (const def of SYNC_POWERSYNC_STREAM_DEFINITIONS) {
      expect(yaml).toContain(`  ${def.name}:\n    auto_subscribe: true`)
    }
    expect(yaml.match(/auto_subscribe: true/g)?.length).toBe(
      SYNC_POWERSYNC_STREAM_DEFINITIONS.length
    )
  })
})
