/**
 * Opening stock cost layer value repair (#2094). Dry run by default.
 *
 *   npx tsx scripts/repair-opening-stock-value.ts                 dry run: prints the plan summary, writes nothing
 *   npx tsx scripts/repair-opening-stock-value.ts --json          the same, one JSON document on stdout
 *   npx tsx scripts/repair-opening-stock-value.ts --apply --confirm-eligible <n>
 *                                                                 writes, after checking that the eligible row
 *                                                                 count equals <n> (so the operator has seen a dry
 *                                                                 run of the same command)
 *
 * What it repairs, and what it deliberately does not:
 * - It multiplies `received_value` and `remaining_value` of opening stock cost layers by `10^exponent` of the
 *   organization currency. The posting wrote them 100x small for a two-decimal currency (#2094).
 * - It does not touch journal entries, allocations or posted documents. Those are derived from the layer and
 *   are a separate decision, and this script reports how many of them are affected so the decision has numbers.
 * - It never runs on its own: no route, cron, deploy or seed calls it, and an apply run needs the owner's go
 *   for that named run.
 *
 * Idempotent by construction: a layer is eligible only while its value still equals its posting's journal
 * amount (see `opening-stock-value-repair.ts`), so a second run finds nothing to write.
 */
import "dotenv/config"
import { sql } from "drizzle-orm"
import { db } from "../src/db.js"
import { planOpeningStockValueRepair, type OpeningLayerRow } from "../src/api/modules/inventory-costing/opening-stock-value-repair.js"

interface Args {
  apply: boolean
  json: boolean
  confirmEligible: number | null
}

function parseArgs(argv: string[]): Args {
  const out: Args = { apply: false, json: false, confirmEligible: null }
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i]
    if (arg === "--apply") out.apply = true
    else if (arg === "--json") out.json = true
    else if (arg === "--confirm-eligible") {
      const value = Number(argv[i + 1])
      if (!Number.isInteger(value) || value < 0) throw new Error("--confirm-eligible needs a non-negative integer")
      out.confirmEligible = value
      i += 1
    } else throw new Error(`unknown argument: ${arg}`)
  }
  if (out.apply && out.confirmEligible === null) throw new Error("--apply needs --confirm-eligible <n> from a dry run")
  return out
}

/**
 * Opening layers with the journal amount of their posting. The journal is the second witness of the same
 * wrong number, which is what makes the repair idempotent without a marker table.
 */
async function readOpeningLayers(): Promise<OpeningLayerRow[]> {
  const result = await db.execute(sql`
    select
      l.org_id::text as org_id,
      l.id::text as layer_id,
      m.source_id::text as source_id,
      l.currency::text as currency,
      l.received_value::bigint as received_value,
      l.remaining_value::bigint as remaining_value,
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
      // A posting without a journal entry has no witness; the planner skips it rather than guess.
      journalAmountMinor: journal === 0 ? null : journal,
    }
  })
}

/** Counts what the repair would leave inconsistent if it only touched layers: reported, never written. */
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

async function applyPlan(rows: ReturnType<typeof planOpeningStockValueRepair>["rows"]): Promise<number> {
  const eligible = rows.filter((r) => r.eligible)
  if (eligible.length === 0) return 0
  await db.transaction(async (tx) => {
    for (const row of eligible) {
      await tx.execute(sql`
        update inventory_cost_layers
        set received_value = ${row.receivedAfter}, remaining_value = ${row.remainingAfter}, updated_at = now()
        where org_id = ${row.orgId} and id = ${row.layerId}
      `)
    }
  })
  return eligible.length
}

async function main(): Promise<void> {
  const args = parseArgs(process.argv.slice(2))
  const layers = await readOpeningLayers()
  const plan = planOpeningStockValueRepair(layers)
  const derived = await readDerivedCounts()
  const report = { ...plan.summary, ...derived, apply: args.apply }

  if (args.apply) {
    if (args.confirmEligible !== plan.summary.eligibleLayers) {
      console.error(
        `refused: --confirm-eligible ${args.confirmEligible} but this run computes ${plan.summary.eligibleLayers} eligible layers. Run the dry run first.`
      )
      process.exit(2)
    }
    const written = await applyPlan(plan.rows)
    const after = planOpeningStockValueRepair(await readOpeningLayers())
    const out = { ...report, written, eligibleAfterApply: after.summary.eligibleLayers }
    if (args.json) console.log(JSON.stringify(out, null, 2))
    else {
      console.log(`wrote ${written} layers`)
      console.log(`eligible after apply: ${after.summary.eligibleLayers} (0 means the repair is complete and re-running is a no-op)`)
    }
    return
  }

  if (args.json) console.log(JSON.stringify(report, null, 2))
  else {
    console.log(`opening stock cost layers seen: ${report.layersSeen}`)
    console.log(`eligible: ${report.eligibleLayers} across ${report.organisations} organisations`)
    console.log(`received value difference: ${report.receivedDifferenceMinor} minor units`)
    console.log(`remaining value difference: ${report.remainingDifferenceMinor} minor units`)
    console.log(`skipped: ${JSON.stringify(report.skipped)}`)
    console.log(`derived rows this repair does not touch: ${report.allocationsAffected} allocations, ${report.deliveriesAffected} deliveries`)
    console.log("dry run: nothing written. Re-run with --apply --confirm-eligible <n> after the owner approves.")
  }
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : String(error))
  process.exit(3)
})
