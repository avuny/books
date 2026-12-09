/**
 * Customer-payment offline capture. Split out of
 * `customer-payment-api.ts` on purpose: the outbox/Drizzle chain
 * pulls in expo-sqlite, which cannot load under vitest, and the API
 * normaliser tests must stay runnable in node.
 *
 * A capture is a promise, never Paid: it can only allocate once its
 * invoice is POSTED, so the server stores it as a capture with
 * `expiresAt` = capturedAt + 72h. A capture that replays after
 * expiry is marked failed with SYNC_PAYMENT_EXPIRED.
 */
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { SYNC_SCHEMA_VERSION } from '@avuny/contracts/sync';
import type { CustomerPaymentCapturePatch } from '@avuny/contracts/sync';
import { enqueueWithLocalRecord } from '../../../lib/db/outbox';
import { customerPayments as customerPaymentsTable } from '../../../lib/db/schema';
import { newId } from '../../../lib/ids';
import { paymentExpiresAt } from '../../../lib/sync/pos';

export interface EnqueuePaymentCaptureResult {
  /** Client UUIDv7 of the capture. The server maps it on replay. */
  clientId: string;
  /** capturedAt + 72h. After this the capture is expired, never posted. */
  expiresAt: string;
}

/**
 * Enqueue a payment capture. The local capture row and the outbox
 * entry are written in ONE local Drizzle transaction. The local row
 * stays PENDING — the phone never renders it as Paid.
 */
export async function enqueuePaymentCapture(
  orgId: string,
  patch: CustomerPaymentCapturePatch,
  capturedAt: Date = new Date(),
): Promise<EnqueuePaymentCaptureResult> {
  const clientId = newId();
  const expiresAt = paymentExpiresAt(capturedAt).toISOString();
  await enqueueWithLocalRecord(
    {
      entity: 'customer_payment',
      entityId: clientId,
      op: 'create',
      patch: patch as unknown as Record<string, unknown>,
      schemaVersion: SYNC_SCHEMA_VERSION,
      clientTimestamp: capturedAt.toISOString(),
    },
    async (tx) => {
      await tx.insert(customerPaymentsTable).values({
        id: clientId,
        tenantId: orgId,
        number: null,
        partyId: patch.partyId,
        salesInvoiceId: patch.salesInvoiceId ?? null,
        method: patch.method,
        amountMinor: patch.amountMinor,
        status: 'PENDING',
        expiresAt,
        syncStatus: 'pending',
      });
    },
  );
  return { clientId, expiresAt };
}

export function useEnqueuePaymentCapture(orgId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (args: {
      patch: CustomerPaymentCapturePatch;
      capturedAt?: Date;
    }) => enqueuePaymentCapture(orgId, args.patch, args.capturedAt),
    onSuccess: () => {
      void queryClient.invalidateQueries({
        queryKey: ['customer-payments', orgId],
      });
    },
  });
}
