/**
 * Sales-order offline create. Split out of `sales-order-api.ts` on
 * purpose: the outbox/Drizzle chain pulls in expo-sqlite, which
 * cannot load under vitest, and the API normaliser tests must stay
 * runnable in node. The form imports from here, not from the api
 * file.
 */
import { useMutation, useQueryClient } from '@tanstack/react-query';
import type { CreateSalesOrderInput } from '@avuny/contracts/sales-order';
import { SYNC_SCHEMA_VERSION } from '@avuny/contracts/sync';
import { enqueueWithLocalRecord } from '../../../lib/db/outbox';
import { salesOrders as salesOrdersTable } from '../../../lib/db/schema';
import { newId } from '../../../lib/ids';

export interface EnqueueSalesOrderResult {
  /** Client UUIDv7 of the draft. The server maps it to its own id on replay. */
  clientId: string;
}

/**
 * Create a sales order as a DRAFT via the sync outbox. The local
 * draft row and the outbox entry are written in ONE local Drizzle
 * transaction — otherwise you get a draft that will never sync, or
 * an outbox entry for a rolled-back draft. The server replays the
 * mutation via POST /sync/mutations, re-validates (customer, lines,
 * prices, tax) and recomputes totals; the phone's totals are never
 * trusted. The order stays DRAFT until the server confirms it.
 */
export async function enqueueSalesOrderCreate(
  orgId: string,
  input: CreateSalesOrderInput,
): Promise<EnqueueSalesOrderResult> {
  const clientId = newId();
  await enqueueWithLocalRecord(
    {
      entity: 'sales_order',
      entityId: clientId,
      op: 'create',
      patch: input as unknown as Record<string, unknown>,
      schemaVersion: SYNC_SCHEMA_VERSION,
      clientTimestamp: new Date().toISOString(),
    },
    async (tx) => {
      await tx.insert(salesOrdersTable).values({
        id: clientId,
        tenantId: orgId,
        number: null,
        partyId: input.partyId,
        status: 'DRAFT',
        totalAmount: null,
        syncStatus: 'pending',
      });
    },
  );
  return { clientId };
}

export function useEnqueueSalesOrderCreate(orgId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: CreateSalesOrderInput) =>
      enqueueSalesOrderCreate(orgId, input),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['sales-orders', orgId] });
    },
  });
}
