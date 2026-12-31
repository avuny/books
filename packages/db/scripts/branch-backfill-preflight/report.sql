-- B2 preflight report (#659), read-only.
--
-- Answers one question per physical warehouse before anything is written: can this warehouse be
-- assigned to a real operational branch, or does it already carry posted history that makes its
-- branch immutable from the moment the column exists?
--
-- The owner decision that settles the rule is 7474678001 (7 Dec): all virtual warehouses are
-- branch-neutral, TRANSIT always keeps a null branch and is a system-only transfer location, a
-- physical warehouse has exactly one branch, locations inherit it through the warehouse, and a
-- physical warehouse's branch is immutable once posted history exists. This report is how the
-- fleet finds out, per organization, which warehouses are already in that second state.
--
-- What it reads: warehouses, stock movements and reservations (through their storage location,
-- because that is where a movement actually happens), inventory transfers (both ends), and
-- inventory cost pools scoped to a warehouse. It does not read documents that only reference a
-- warehouse as a header field; those are listed in the follow-up comment on #659 rather than
-- guessed at here, because a wrong "clean" answer is worse than a missing one.

WITH warehouse_history AS (
    SELECT
        w.org_id,
        w.id AS warehouse_id,
        w.code,
        w.type,
        w.is_default,
        w.is_system,
        w.is_active,
        COALESCE(mv.movements, 0) AS stock_movements,
        COALESCE(rs.reservations, 0) AS open_reservations,
        COALESCE(tr.transfers, 0) AS transfers,
        COALESCE(cp.cost_pools, 0) AS cost_pools
    FROM warehouses w
    LEFT JOIN (
        SELECT l.org_id, l.warehouse_id, COUNT(*) AS movements
        FROM stock_movements sm
        JOIN warehouse_locations l ON l.org_id = sm.org_id AND l.id = sm.location_id
        GROUP BY l.org_id, l.warehouse_id
    ) mv ON mv.org_id = w.org_id AND mv.warehouse_id = w.id
    LEFT JOIN (
        SELECT l.org_id, l.warehouse_id, COUNT(*) AS reservations
        FROM inventory_reservations r
        JOIN warehouse_locations l ON l.org_id = r.org_id AND l.id = r.location_id
        WHERE r.status <> 'RELEASED'
        GROUP BY l.org_id, l.warehouse_id
    ) rs ON rs.org_id = w.org_id AND rs.warehouse_id = w.id
    LEFT JOIN (
        SELECT org_id, warehouse_id, COUNT(*) AS transfers
        FROM (
            SELECT org_id, source_warehouse_id AS warehouse_id FROM inventory_transfers
            UNION ALL
            SELECT org_id, destination_warehouse_id AS warehouse_id FROM inventory_transfers
        ) ends
        GROUP BY org_id, warehouse_id
    ) tr ON tr.org_id = w.org_id AND tr.warehouse_id = w.id
    LEFT JOIN (
        SELECT org_id, scope_warehouse_id AS warehouse_id, COUNT(*) AS cost_pools
        FROM inventory_cost_pools
        WHERE scope_warehouse_id IS NOT NULL
        GROUP BY org_id, scope_warehouse_id
    ) cp ON cp.org_id = w.org_id AND cp.warehouse_id = w.id
)
SELECT
    org_id,
    warehouse_id,
    code,
    type,
    is_default,
    is_system,
    is_active,
    stock_movements,
    open_reservations,
    transfers,
    cost_pools,
    CASE
        WHEN is_system THEN 'branch-neutral (system)'
        WHEN type <> 'PHYSICAL' THEN 'branch-neutral (virtual)'
        WHEN stock_movements + open_reservations + transfers + cost_pools > 0 THEN 'blocked: posted history, branch immutable'
        ELSE 'assignable'
    END AS preflight
FROM warehouse_history
ORDER BY org_id, is_default DESC, code;
