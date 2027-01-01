/**
 * Opening stock cost layer repair: DRY RUN PREPARATION ONLY (#2094).
 *
 *   npx tsx scripts/repair-opening-stock-value.ts --cutoff 2026-12-24T01:00:00Z           report candidates, write nothing
 *   npx tsx scripts/repair-opening-stock-value.ts --cutoff ... --json                     the same, one JSON document
 *   npx tsx scripts/repair-opening-stock-value.ts --cutoff ... --manifest /tmp/m.json     also write the row-level manifest
 *   npx tsx scripts/repair-opening-stock-value.ts --verify-manifest /tmp/m.json           re-read and refuse on any drift
 *   npx tsx scripts/repair-opening-stock-value.ts --apply ...                            REFUSED, see below
 *
 * `--cutoff` is the moment the fixed posting (#2096) reached the environment. It is required for any candidate
 * count, because journal equality alone cannot separate a legacy 100x-small layer from a correct post-fix layer:
 * both equal their posting's journal amount. With no cutoff this script reports classes and refuses to name
 * candidates.
 *
 * **There is no apply path, on purpose.** Of the three things a defensible repair needs, two are now in place and
 * one is a decision that is not this script's to make:
 *
 * 1. DONE — selection is anchored in the posting path, not journal equality. The population is read through
 *    `stock_movements` where `type = 'opening'` and `source_type = 'item_opening'` with the journal joined on the
 *    same source, so no layer written by any other posting can enter it; within it the cutoff separates legacy
 *    from post-fix rows, an already-multiplied row is excluded by arithmetic, and a row created inside the window
 *    before the cutoff is excluded as `AMBIGUOUS_AT_CUTOFF` instead of being guessed either way. What is NOT
 *    proved: that the cutoff timestamp equals the deploy. It is an operator input and the report says so.
 * 2. DONE as preparation — `--manifest` writes the candidate rows with their before-values and a digest, and
 *    `--verify-manifest` re-reads and refuses on a moved cutoff, a row that left the candidate set, a candidate
 *    that appeared, or any before-value that moved. An apply, when one exists, must refuse without a passing
 *    verification; today it refuses because it does not exist.
 * 3. OPEN — a decision on journals, allocations and delivery costs. A layer-only change makes the layer disagree
 *    with its own journal and breaks the stock reconciliation that exists to prove the ledger. Restating posted
 *    money is an accounting event, not an UPDATE.
 *
 * It reads only. Nothing here routes, schedules or deploys, and it has never touched a real environment.
 */
import "dotenv/config"
import { sql } from "drizzle-orm"
import { db } from "../src/db.js"
import {
  buildRepairManifest,
  DEFAULT_CUTOFF_WINDOW_MINUTES,
  selectOpeningStockRepairCandidates,
  verifyRepairManifest,
  type OpeningLayerRow,
  type RepairManifest,
} from "../src/api/modules/inventory-costing/opening-stock-value-repair.js"

interface Args {
  json: boolean
  cutoff: string | null
  apply: boolean
  cutoffWindowMinutes: number
  manifestPath: string | null
  verifyManifestPath: string | null
}

function parseArgs(argv: string[]): Args {
  const out: Args = {
    json: false,
    cutoff: null,
    apply: false,
    cutoffWindowMinutes: DEFAULT_CUTOFF_WINDOW_MINUTES,
    manifestPath: null,
    verifyManifestPath: null,
  }
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i]
    if (arg === "--json") out.json = true
    else if (arg === "--apply") out.apply = true
    else if (arg === "--cutoff-window-minutes") {
      const value = argv[i + 1]
      if (!value) throw new Error("--cutoff-window-minutes needs a number")
      out.cutoffWindowMinutes = Number(value)
      i += 1
    } else if (arg === "--manifest") {
      const value = argv[i + 1]
      if (!value) throw new Error("--manifest needs a file path")
      out.manifestPath = value
      i += 1
    } else if (arg === "--verify-manifest") {
      const value = argv[i + 1]
      if (!value) throw new Error("--verify-manifest needs a file path")
      out.verifyManifestPath = value
      i += 1
    } else if (arg === "--cutoff") {
      const value = argv[i + 1]
      if (!value) throw new Error("--cutoff needs an ISO timestamp")
      out.cutoff = value
      i += 1
    } else throw new Error(`unknown argument: ${arg}`)
  }
  return out
}

/** Opening layers with their posting's journal amount and creation time. */
async function readOpeningLayers(): Promise<OpeningLayerRow[]> {
  const result = await db.execute(sql`
    select
      l.org_id::text as org_id,
      l.id::text as layer_id,
      m.source_id::text as source_id,
      l.currency::text as currency,
      l.received_value::bigint as received_value,
      l.remaining_value::bigint as remaining_value,
      l.created_at as created_at,
      coalesce((
        select sum(jl.debit)
        from journal_entry_lines jl
        join journal_entries je on je.id = jl.journal_entry_id
        where je.org_id = l.org_id
          and je.source_type = 'item_opening'
          and je.source_id = m.source_id
          and je.status = 'POSTED'
      ), 0)::bigint as journal_amount
    from inventory_cost_layers l
    join stock_movement_lines sml on sml.org_id = l.org_id and sml.id = l.source_movement_line_id
    join stock_movements m on m.org_id = sml.org_id and m.id = sml.movement_id
    where m.type = 'opening'
      and m.source_type = 'item_opening'
    order by l.org_id, l.id
  `)
  const rows = (result as unknown as { rows: Record<string, unknown>[] }).rows ?? []
  return rows.map((r) => {
    const journal = Number(r.journal_amount ?? 0)
    return {
      orgId: String(r.org_id),
      layerId: String(r.layer_id),
      sourceId: String(r.source_id),
      currency: String(r.currency),
      receivedValue: Number(r.received_value),
      remainingValue: Number(r.remaining_value),
      journalAmountMinor: journal === 0 ? null : journal,
      createdAt: new Date(r.created_at as string).toISOString(),
    }
  })
}

/** Counts the rows a repair would leave inconsistent if it only touched layers: reported, never written. */
async function readDerivedCounts(): Promise<{ allocationsAffected: number; deliveriesAffected: number }> {
  const result = await db.execute(sql`
    select
      (select count(*) from inventory_cost_allocations a
        join inventory_cost_layers l on l.org_id = a.org_id and l.id = a.cost_layer_id
        join stock_movement_lines sml on sml.org_id = l.org_id and sml.id = l.source_movement_line_id
        join stock_movements m on m.org_id = sml.org_id and m.id = sml.movement_id
        where m.type = 'opening' and m.source_type = 'item_opening')::int as allocations_affected,
      (select count(distinct d.id) from sales_deliveries d
        join inventory_cost_allocations a on a.org_id = d.org_id and a.outgoing_movement_line_id is not null
        join inventory_cost_layers l on l.org_id = a.org_id and l.id = a.cost_layer_id
        join stock_movement_lines sml on sml.org_id = l.org_id and sml.id = l.source_movement_line_id
        join stock_movements m on m.org_id = sml.org_id and m.id = sml.movement_id
        where m.type = 'opening' and m.source_type = 'item_opening')::int as deliveries_affected
  `)
  const row = ((result as unknown as { rows: Record<string, unknown>[] }).rows ?? [])[0] ?? {}
  return {
    allocationsAffected: Number(row.allocations_affected ?? 0),
    deliveriesAffected: Number(row.deliveries_affected ?? 0),
  }
}

async function main(): Promise<void> {
  const args = parseArgs(process.argv.slice(2))

  if (args.apply) {
    console.error(
      [
        "refused: this script has no apply path.",
        "Selection is not defensible yet (journal equality cannot separate legacy from post-fix layers), the dry run's",
        "rows are not yet bound to an apply's rows, and a layer-only change breaks the reconciliation it is meant to fix.",
        "The report below is read-only preparation for a decision, not a repair list.",
      ].join(" ")
    )
    process.exit(2)
  }

  const layers = await readOpeningLayers()

  if (args.verifyManifestPath !== null) {
    const { readFileSync } = await import("node:fs")
    const manifest = JSON.parse(readFileSync(args.verifyManifestPath, "utf8")) as RepairManifest
    const fresh = selectOpeningStockRepairCandidates(layers, manifest.cutoff, {
      cutoffWindowMinutes: manifest.cutoffWindowMinutes,
    })
    const verification = verifyRepairManifest(manifest, fresh)
    console.log(JSON.stringify({ writes: "none", ...verification }, null, 2))
    if (!verification.ok) {
      console.error("refused: the fresh read does not match the manifest, so no apply could be bound to it")
      process.exit(4)
    }
    return
  }

  const selection = selectOpeningStockRepairCandidates(layers, args.cutoff, {
    cutoffWindowMinutes: args.cutoffWindowMinutes,
  })
  const derived = await readDerivedCounts()
  const report = { ...selection.summary, cutoff: selection.cutoff, ...derived, writes: "none" }

  if (args.manifestPath !== null) {
    const manifest = buildRepairManifest(selection)
    const { writeFileSync } = await import("node:fs")
    writeFileSync(args.manifestPath, `${JSON.stringify(manifest, null, 2)}\n`, "utf8")
    console.log(`manifest written: ${args.manifestPath} (${manifest.rows.length} rows, digest ${manifest.digest})`)
    console.log("a manifest is not a repair list either: it binds a later apply to these exact before-values.")
  }

  if (args.json) {
    console.log(JSON.stringify(report, null, 2))
    return
  }
  console.log(`opening stock cost layers seen: ${report.layersSeen}`)
  if (selection.cutoff === null) {
    console.log("no --cutoff given: no candidate count and no total. Classes only:")
  } else {
    console.log(`cutoff: ${selection.cutoff}`)
    console.log(`legacy suspects: ${report.legacySuspect} across ${report.organisationsWithSuspects} organisations (candidates, not a verdict)`)
    console.log(`received value difference if they were multiplied: ${report.receivedDifferenceMinor} minor units`)
    console.log(`remaining value difference: ${report.remainingDifferenceMinor} minor units`)
  }
  console.log(`classes: ${JSON.stringify(report.byClass)}`)
  console.log(`derived rows a layer-only change would leave alone: ${report.allocationsAffected} allocations, ${report.deliveriesAffected} deliveries`)
  for (const caveat of report.caveats) console.log(`- ${caveat}`)
  console.log("dry run only: nothing written, and there is no apply path in this script.")
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : String(error))
  process.exit(3)
})
