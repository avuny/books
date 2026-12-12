/**
 * The legacy rows the P1-04 rehearsal migrates (#1406).
 *
 * P1-04 is `0037_inventory_costing_foundation` applied to a database that already holds rows. Every
 * migration run in CI starts from an empty schema, so that migration's `NOT NULL` defaults and its
 * foreign keys have only ever met zero rows. This module writes the rows they have to meet.
 *
 * **The scale is assumed, not measured from production.** `ASSUMED_SCALE` is a chosen size, big
 * enough that the migration meets a populated table and small enough to finish inside a nightly job.
 * When the owner supplies production's rough shape, it changes this one constant and nothing else,
 * and every run prints which scale it used and that the scale was assumed. A number hard-coded here
 * and reported as production-shaped would be a rehearsal of our own guess; a stated assumption is
 * not.
 *
 * The pre-migration schema is history, fixed by `packages/db/drizzle/meta/_journal.json`, so the
 * column lists below are written out rather than read from the catalog: they describe the tables as
 * they stood before 0037, and they cannot drift while the journal keeps 0037 where it is. If one is
 * wrong the inserts fail loudly, which is the rehearsal's own first check.
 */

/** One named size. Every field is an input, so a real shape replaces the numbers, not the code. */
export interface RehearsalScale {
  organizations: number
  itemsPerOrganization: number
  /** Movements per item. The first half are receipts, the rest are issues. */
  movementsPerItem: number
  /** FIFO layers per receipt line: one base layer, the rest derived from it (a conversion's output). */
  layersPerMovement: number
  /** Allocations per issue line, spread over distinct layers of the same item. */
  allocationsPerLayer: number
  /** Legacy zero-value opening layers per organization: the rows W7 flags for review. */
  zeroValueLayersPerOrganization: number
}

/**
 * A chosen size, not production's. It is roughly 3,500 rows across the tables 0037 touches: enough
 * that every `ADD COLUMN ... NOT NULL DEFAULT` rewrites rows, every one of the migration's foreign
 * keys has rows to validate, and the zero-value layers W7 flags are a small minority rather than
 * the whole table. A local run of this size finishes in seconds, so a nightly job can hold it.
 */
export const ASSUMED_SCALE: RehearsalScale = {
  organizations: 2,
  itemsPerOrganization: 50,
  movementsPerItem: 8,
  layersPerMovement: 2,
  allocationsPerLayer: 2,
  zeroValueLayersPerOrganization: 5,
}

/** Printed next to every run, so a number is never read as production's. */
export const SCALE_SOURCE = "scale assumed, not measured from production"

const ENV_KEYS: Record<keyof RehearsalScale, string> = {
  organizations: "REHEARSAL_ORGANIZATIONS",
  itemsPerOrganization: "REHEARSAL_ITEMS_PER_ORG",
  movementsPerItem: "REHEARSAL_MOVEMENTS_PER_ITEM",
  layersPerMovement: "REHEARSAL_LAYERS_PER_MOVEMENT",
  allocationsPerLayer: "REHEARSAL_ALLOCATIONS_PER_LAYER",
  zeroValueLayersPerOrganization: "REHEARSAL_ZERO_VALUE_LAYERS_PER_ORG",
}

/** The assumed scale, with any `REHEARSAL_*` override applied. Unset or unparseable keeps the default. */
export function scaleFromEnv(
  env: NodeJS.ProcessEnv = process.env,
  base: RehearsalScale = ASSUMED_SCALE
): RehearsalScale {
  const scale = { ...base }
  for (const [field, key] of Object.entries(ENV_KEYS) as [keyof RehearsalScale, string][]) {
    const raw = env[key]
    if (raw === undefined || raw.trim() === "") continue
    const value = Number(raw)
    if (!Number.isInteger(value) || value < 0) {
      throw new Error(`${key} must be a non-negative integer, got "${raw}"`)
    }
    scale[field] = value
  }
  return scale
}

/**
 * A named run: the rows it stages and the wall time its costing migration is allowed.
 *
 * Two profiles, because they answer different questions. `correctness` is small and answers "did the
 * migration do the right thing to rows"; `volume` is large and answers "how long does it take when
 * the tables are not small", which is the only question a deploy window cares about. A 69ms figure on
 * 810 layers says nothing about a deploy window, so the volume run carries a budget and fails loudly
 * when the migration stops being fast. Both are assumed scales, and both print that they are.
 */
export interface RehearsalProfile {
  name: "correctness" | "volume"
  scale: RehearsalScale
  /** The costing migration's own wall time must stay under this, or the volume run fails. */
  costingMigrationBudgetMs: number
}

export const PROFILES: Record<RehearsalProfile["name"], RehearsalProfile> = {
  correctness: { name: "correctness", scale: ASSUMED_SCALE, costingMigrationBudgetMs: 30_000 },
  volume: {
    name: "volume",
    scale: {
      organizations: 1,
      itemsPerOrganization: 2_000,
      movementsPerItem: 100,
      layersPerMovement: 1,
      allocationsPerLayer: 1,
      zeroValueLayersPerOrganization: 25,
    },
    // Generous on purpose: it is a ceiling that catches a migration that stops being fast (a
    // blocking rewrite, a validation scan that was not there before), not a performance target.
    costingMigrationBudgetMs: 120_000,
  },
}

/** The profile named by `REHEARSAL_PROFILE` (correctness by default), with any scale overrides applied. */
export function profileFromEnv(env: NodeJS.ProcessEnv = process.env): RehearsalProfile {
  const name = (env.REHEARSAL_PROFILE ?? "correctness").trim() as RehearsalProfile["name"]
  const profile = PROFILES[name]
  if (!profile) {
    throw new Error(
      `REHEARSAL_PROFILE must be one of ${Object.keys(PROFILES).join(", ")}, got "${name}"`
    )
  }
  return { ...profile, scale: scaleFromEnv(env, profile.scale) }
}

/** The shape as one line, for the run output and the issue. */
export function describeScale(scale: RehearsalScale): string {
  return (
    `${scale.organizations} organization(s) x ${scale.itemsPerOrganization} items x ` +
    `${scale.movementsPerItem} movements x ${scale.layersPerMovement} layers, ` +
    `${scale.allocationsPerLayer} allocation(s) per issue line, ` +
    `${scale.zeroValueLayersPerOrganization} legacy zero-value layer(s) per organization ` +
    `(${SCALE_SOURCE})`
  )
}

/**
 * Rows that already exist in a real database before the migration does. Resolved from the database
 * rather than invented here: a unit and an adjustment reason are reference data, and a rehearsal
 * that made its own would be testing a different database than the one it is meant to resemble.
 */
export interface RehearsalReferences {
  currency: string
  timezone: string
  baseUnitId: string
  adjustmentReasonId: string
}

/**
 * The reference rows a production database already holds when 0037 runs.
 *
 * `seedReferenceData` cannot stand in here: it syncs tables that later migrations create
 * (`catalog_modules`, the sidebar), so it needs a schema 0037 is not yet part of. What the fixtures
 * point at is a currency, a timezone, a unit and an adjustment reason, and those tables all exist
 * before 0037 does - which is exactly the situation the migration will meet in production.
 */
export const MINIMUM_REFERENCE_STATEMENTS = [
  `insert into currencies (code, name, symbol) values ('USD', 'US Dollar', '$') on conflict do nothing`,
  `insert into timezones (name) values ('UTC') on conflict do nothing`,
  `insert into units (id, name, symbol, type) values ('00000000-0000-4000-8000-000000000001', 'Piece', 'pc', 'count') on conflict do nothing`,
  `insert into inventory_adjustment_reasons (id, code, name, direction, is_system)
     values ('00000000-0000-4000-8000-000000000002', 'REHEARSAL', 'Rehearsal count', 'BOTH', true)
   on conflict do nothing`,
]

/** Writes the minimum reference rows through the driver. */
export async function loadMinimumReferenceData(db: {
  execute: (query: unknown) => Promise<unknown>
}): Promise<void> {
  const { sql } = await import("@avuny/db")
  for (const statement of MINIMUM_REFERENCE_STATEMENTS) await db.execute(sql.raw(statement))
}

export interface RehearsalVolume {
  organizationIds: string[]
  organizations: number
  warehouses: number
  locations: number
  itemCategories: number
  unitCollections: number
  items: number
  inventoryItems: number
  stockMovements: number
  stockMovementLines: number
  costLayers: number
  zeroValueLayers: number
  costAllocations: number
  inventoryAdjustments: number
  adjustmentLines: number
  rows: number
}

export interface RehearsalFixtures {
  statements: string[]
  volume: RehearsalVolume
}

const INSERT_CHUNK = 200

const lit = (value: string | number | boolean | null): string => {
  if (value === null) return "null"
  if (typeof value === "number") return String(value)
  if (typeof value === "boolean") return value ? "true" : "false"
  return `'${value.replace(/'/g, "''")}'`
}

/** One statement per chunk of rows, so a rehearsal of any size stays a handful of round trips. */
function insertStatements(
  table: string,
  columns: string[],
  rows: (string | number | boolean | null)[][]
): string[] {
  const out: string[] = []
  for (let i = 0; i < rows.length; i += INSERT_CHUNK) {
    const chunk = rows.slice(i, i + INSERT_CHUNK)
    const values = chunk.map((row) => `(${row.map((v) => lit(v)).join(", ")})`).join(", ")
    out.push(`insert into "${table}" (${columns.map((c) => `"${c}"`).join(", ")}) values ${values}`)
  }
  return out
}

/**
 * Deterministic ids: the same scale produces the same rows, so a failure can be reproduced and two
 * runs can be compared. A v4-shaped uuid built from a counter, not a random one.
 */
function makeIds() {
  let n = 0
  return () => `00000000-0000-4000-8000-${(n++).toString(16).padStart(12, "0")}`
}

/**
 * The whole legacy fixture as plain SQL, so the same rows can be written through the driver in CI
 * and through psql in a local rehearsal. Pure: no database, no clock beyond a fixed base time.
 */
export function legacyFixtureStatements(
  scale: RehearsalScale,
  refs: RehearsalReferences
): RehearsalFixtures {
  const id = makeIds()
  const rows = {
    organizations: [] as (string | number | boolean | null)[][],
    warehouses: [] as (string | number | boolean | null)[][],
    locations: [] as (string | number | boolean | null)[][],
    itemCategories: [] as (string | number | boolean | null)[][],
    unitCollections: [] as (string | number | boolean | null)[][],
    items: [] as (string | number | boolean | null)[][],
    inventoryItems: [] as (string | number | boolean | null)[][],
    stockMovements: [] as (string | number | boolean | null)[][],
    stockMovementLines: [] as (string | number | boolean | null)[][],
    costLayers: [] as (string | number | boolean | null)[][],
    costAllocations: [] as (string | number | boolean | null)[][],
    inventoryAdjustments: [] as (string | number | boolean | null)[][],
    adjustmentLines: [] as (string | number | boolean | null)[][],
  }
  const organizationIds: string[] = []
  let zeroValueLayers = 0

  const baseTime = Date.UTC(2026, 0, 1)
  const at = (minutes: number) => new Date(baseTime + minutes * 60_000).toISOString()

  for (let o = 0; o < scale.organizations; o++) {
    const orgId = id()
    organizationIds.push(orgId)
    rows.organizations.push([orgId, `rehearsal-${o + 1}`, `Rehearsal org ${o + 1}`, refs.currency, refs.timezone])

    // Two warehouses: the one that holds stock, and a virtual one for the other side of every movement.
    const warehouseId = id()
    const virtualWarehouseId = id()
    rows.warehouses.push([warehouseId, orgId, `REH-WH-${o + 1}`, `Rehearsal warehouse ${o + 1}`, "physical"])
    rows.warehouses.push([virtualWarehouseId, orgId, `REH-VWH-${o + 1}`, `Rehearsal virtual ${o + 1}`, "virtual"])

    const storageLocationId = id()
    const stagingLocationId = id()
    const virtualLocationId = id()
    const location = (
      locationId: string,
      whId: string,
      code: string,
      name: string,
      purpose: string,
      depth: number
    ) =>
      rows.locations.push([
        locationId,
        orgId,
        whId,
        code,
        code,
        name,
        "bin",
        purpose,
        `{${locationId}}`,
        depth,
        depth === 0,
      ])
    location(storageLocationId, warehouseId, `REH-${o + 1}-A1`, "Storage", "storage", 0)
    location(stagingLocationId, warehouseId, `REH-${o + 1}-S1`, "Staging", "staging", 0)
    location(virtualLocationId, virtualWarehouseId, `REH-${o + 1}-V1`, "In transit", "in_transit", 0)

    const categoryId = id()
    rows.itemCategories.push([categoryId, orgId, `Rehearsal ${o + 1}`])
    const collectionId = id()
    rows.unitCollections.push([collectionId, orgId, refs.baseUnitId, `Rehearsal units ${o + 1}`])

    const receipts = Math.floor(scale.movementsPerItem / 2)
    const issues = scale.movementsPerItem - receipts
    let minute = 0

    for (let i = 0; i < scale.itemsPerOrganization; i++) {
      const itemId = id()
      rows.items.push([
        itemId,
        orgId,
        `Rehearsal item ${o + 1}-${i + 1}`,
        refs.baseUnitId,
        collectionId,
        categoryId,
        "fifo",
      ])
      const inventoryItemId = id()
      rows.inventoryItems.push([inventoryItemId, orgId, itemId, warehouseId, storageLocationId, 0, 0])

      const layerIds: string[] = []
      let issueIndex = 0
      for (let m = 0; m < scale.movementsPerItem; m++) {
        const isReceipt = m < receipts
        const movementId = id()
        const lineId = id()
        const quantity = isReceipt ? 10 : 2
        rows.stockMovements.push([
          movementId,
          orgId,
          isReceipt ? "purchase" : "sale",
          at(minute++),
          `rehearsal-${o + 1}-${i + 1}-${m + 1}`,
        ])
        rows.stockMovementLines.push([
          lineId,
          orgId,
          movementId,
          1,
          itemId,
          isReceipt ? virtualLocationId : storageLocationId,
          isReceipt ? storageLocationId : virtualLocationId,
          quantity,
        ])
        if (isReceipt) {
          // One base layer per receipt line, then derived layers that came out of a conversion: the
          // unique index on (line, item) allows only one base layer, so the rest carry an origin.
          const baseLayerId = id()
          rows.costLayers.push([
            baseLayerId,
            orgId,
            inventoryItemId,
            itemId,
            lineId,
            quantity,
            quantity,
            10_000,
            10_000,
            refs.currency,
            at(minute),
            null,
          ])
          layerIds.push(baseLayerId)
          for (let l = 1; l < scale.layersPerMovement; l++) {
            const derivedId = id()
            rows.costLayers.push([
              derivedId,
              orgId,
              inventoryItemId,
              itemId,
              lineId,
              1,
              1,
              1_000,
              1_000,
              refs.currency,
              at(minute),
              baseLayerId,
            ])
            layerIds.push(derivedId)
          }
        } else {
          for (let a = 0; a < scale.allocationsPerLayer && layerIds.length > 0; a++) {
            const layerId = layerIds[(issueIndex * scale.allocationsPerLayer + a) % layerIds.length]!
            rows.costAllocations.push([id(), orgId, lineId, layerId, 1, 500])
          }
          issueIndex++
        }
      }
    }

    // Legacy opening layers written with no value: the rows W7 flags rather than changes. Each needs
    // its own source line, because one base layer per (line, item) is what the unique index allows.
    for (let z = 0; z < scale.zeroValueLayersPerOrganization; z++) {
      const movementId = id()
      const lineId = id()
      const itemId = rows.items[rows.items.length - 1 - z]![0] as string
      const inventoryItemId = rows.inventoryItems[rows.inventoryItems.length - 1 - z]![0] as string
      rows.stockMovements.push([
        movementId,
        orgId,
        "opening",
        at(minute++),
        `rehearsal-opening-${o + 1}-${z + 1}`,
      ])
      rows.stockMovementLines.push([
        lineId,
        orgId,
        movementId,
        1,
        itemId,
        virtualLocationId,
        storageLocationId,
        5,
      ])
      rows.costLayers.push([
        id(),
        orgId,
        inventoryItemId,
        itemId,
        lineId,
        5,
        5,
        0,
        0,
        refs.currency,
        at(minute),
        null,
      ])
      zeroValueLayers++
    }

    // A counted adjustment, so `inventory_adjustment_lines` has legacy rows for its six new columns.
    for (let a = 0; a < 2; a++) {
      const adjustmentId = id()
      rows.inventoryAdjustments.push([
        adjustmentId,
        orgId,
        `ADJ-${String(o + 1).padStart(3, "0")}${String(a + 1).padStart(3, "0")}`,
        new Date(baseTime).toISOString().slice(0, 10),
        warehouseId,
        refs.adjustmentReasonId,
      ])
      for (let l = 0; l < 2; l++) {
        const itemId = rows.items[rows.items.length - 1 - l]![0] as string
        rows.adjustmentLines.push([
          id(),
          orgId,
          adjustmentId,
          l + 1,
          itemId,
          storageLocationId,
          refs.baseUnitId,
          5,
          refs.baseUnitId,
          5,
          5,
          0,
        ])
      }
    }
  }

  const statements = [
    ...insertStatements(
      "organizations",
      ["id", "code", "name", "default_currency", "timezone"],
      rows.organizations
    ),
    ...insertStatements(
      "warehouses",
      ["id", "org_id", "code", "name", "type"],
      rows.warehouses
    ),
    ...insertStatements(
      "warehouse_locations",
      [
        "id",
        "org_id",
        "warehouse_id",
        "code",
        "full_code",
        "name",
        "type",
        "purpose",
        "path_ids",
        "tree_depth",
        "is_stockable",
      ],
      rows.locations
    ),
    ...insertStatements("item_categories", ["id", "org_id", "name"], rows.itemCategories),
    ...insertStatements(
      "unit_collections",
      ["id", "org_id", "base_unit_id", "name"],
      rows.unitCollections
    ),
    ...insertStatements(
      "items",
      ["id", "org_id", "name", "base_unit_id", "unit_collection_id", "category_id", "inventory_valuation_method"],
      rows.items
    ),
    ...insertStatements(
      "inventory_items",
      ["id", "org_id", "item_id", "warehouse_id", "location_id", "on_hand_qty", "reserved_qty"],
      rows.inventoryItems
    ),
    ...insertStatements(
      "stock_movements",
      ["id", "org_id", "type", "posted_at", "source_ref"],
      rows.stockMovements
    ),
    ...insertStatements(
      "stock_movement_lines",
      ["id", "org_id", "movement_id", "line_no", "item_id", "from_location_id", "to_location_id", "quantity"],
      rows.stockMovementLines
    ),
    ...insertStatements(
      "inventory_cost_layers",
      [
        "id",
        "org_id",
        "inventory_item_id",
        "item_id",
        "source_movement_line_id",
        "received_qty",
        "remaining_qty",
        "received_value",
        "remaining_value",
        "currency",
        "received_at",
        "origin_cost_layer_id",
      ],
      rows.costLayers
    ),
    ...insertStatements(
      "inventory_cost_allocations",
      ["id", "org_id", "outgoing_movement_line_id", "cost_layer_id", "allocated_qty", "allocated_value"],
      rows.costAllocations
    ),
    ...insertStatements(
      "inventory_adjustments",
      ["id", "org_id", "number", "date", "warehouse_id", "reason_id"],
      rows.inventoryAdjustments
    ),
    ...insertStatements(
      "inventory_adjustment_lines",
      [
        "id",
        "org_id",
        "adjustment_id",
        "line_no",
        "item_id",
        "location_id",
        "unit_id",
        "counted_quantity",
        "base_unit_id",
        "system_quantity_base",
        "counted_quantity_base",
        "quantity_delta_base",
      ],
      rows.adjustmentLines
    ),
  ]

  const volume: RehearsalVolume = {
    organizationIds,
    organizations: rows.organizations.length,
    warehouses: rows.warehouses.length,
    locations: rows.locations.length,
    itemCategories: rows.itemCategories.length,
    unitCollections: rows.unitCollections.length,
    items: rows.items.length,
    inventoryItems: rows.inventoryItems.length,
    stockMovements: rows.stockMovements.length,
    stockMovementLines: rows.stockMovementLines.length,
    costLayers: rows.costLayers.length,
    zeroValueLayers,
    costAllocations: rows.costAllocations.length,
    inventoryAdjustments: rows.inventoryAdjustments.length,
    adjustmentLines: rows.adjustmentLines.length,
    rows: Object.values(rows).reduce((n, table) => n + table.length, 0),
  }
  return { statements, volume }
}

/** Writes the fixtures through the driver, in order, and reports what it wrote. */
export async function loadLegacyFixtures(
  db: { execute: (query: unknown) => Promise<unknown> },
  scale: RehearsalScale,
  refs: RehearsalReferences
): Promise<RehearsalVolume> {
  const { statements, volume } = legacyFixtureStatements(scale, refs)
  // `sql` comes from the caller's driver module; importing it here would tie this file to one.
  const { sql } = await import("@avuny/db")
  for (const statement of statements) await db.execute(sql.raw(statement))
  return volume
}
