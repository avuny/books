/**
 * Opening stock cost layer repair: DRY RUN PREPARATION ONLY (#2094).
 *
 *   npx tsx scripts/repair-opening-stock-value.ts --cutoff 2026-12-24T01:00:00Z           report candidates, write nothing
 *   npx tsx scripts/repair-opening-stock-value.ts --cutoff ... --json                     the same, one JSON document
 *   npx tsx scripts/repair-opening-stock-value.ts --apply ...                            REFUSED, see below
 *
 * `--cutoff` is the moment the fixed posting (#2096) reached the environment. It is required for any candidate
 * count, because journal equality alone cannot separate a legacy 100x-small layer from a correct post-fix layer:
 * both equal their posting's journal amount. With no cutoff this script reports classes and refuses to name
 * candidates.
 *
 * **There is no apply path, on purpose.** Three things are missing before one can exist, and pretending
 * otherwise would be worse than having none:
 *
 * 1. Selection anchored in the posting path or the cutoff, not journal equality (the cutoff above is the start,
 *    not the proof: a layer posted in flight around the deploy needs its own check).
 * 2. Exact row-level agreement between the rows a dry run listed and the rows an apply touches, with a refusal
 *    if any row's before-value moved in between.
 * 3. A decision on journals, allocations and delivery costs. A layer-only change makes the layer disagree with
 *    its own journal and breaks the stock reconciliation that exists to prove the ledger. Restating posted money
 *    is an accounting event, not an UPDATE.
 *
 * It reads only. Nothing here routes, schedules or deploys, and it has never touched a real environment.
 */
import "dotenv/config"
import { sql } from "drizzle-orm"
import { db } from "../src/db.js"
import { selectOpeningStockRepairCandidates, type OpeningLayerRow } from "../src/api/modules/inventory-costing/opening-stock-value-repair.js"

interface Args {
  json: boolean
  cutoff: string | null
  apply: boolean
}

function parseArgs(argv: string[]): Args {
  const out: Args = { json: false, cutoff: null, apply: false }
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i]
    if (arg === "--json") out.json = true
    else if (arg === "--apply") out.apply = true
    else if (arg === "--cutoff") {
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
  const selection = selectOpeningStockRepairCandidates(layers, args.cutoff)
  const derived = await readDerivedCounts()
  const report = { ...selection.summary, cutoff: selection.cutoff, ...derived, writes: "none" }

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
