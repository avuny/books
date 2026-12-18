/**
 * Sidebar API layer — the only file in this feature that knows the
 * hand-written API client (`src/api/client.ts`) and the raw HTTP envelope.
 *
 * Endpoint (verified against the server routes on this branch):
 * - GET /sidebar/{orgId}/sidebar
 *   (`/sidebar` mount in `apps/server/src/api/routes.ts`; route path
 *   `/{orgId}/sidebar` in
 *   `apps/server/src/api/modules/sidebar/hono-routes/get-my-sidebar.route.ts`,
 *   response `SidebarDtoSchema` from `@avuny/contracts/sidebar`).
 * The response is per-user, per-org, permission- + module-filtered, and is
 * the only client-facing endpoint that combines permissions + enabled
 * modules (AUDIT.md §b). Validated against the contracts Zod schema; the
 * `{ success: true, data }` envelope the server sends is validated too
 * (see `resultToResponse` in `packages/utils/src/response.ts`).
 */
import { useQuery } from '@tanstack/react-query';
import {
  SidebarDtoSchema,
  type SidebarDto,
  type SidebarOptionName,
} from '@avuny/contracts/sidebar';
import { z } from '@avuny/zod';
import { apiClient } from '../../api/client';

const SidebarEnvelopeSchema = z.object({
  success: z.literal(true),
  data: SidebarDtoSchema,
});

/** Reject a malformed sidebar envelope rather than rendering a wrong menu. */
export const normalizeSidebar = (data: unknown): SidebarDto =>
  SidebarEnvelopeSchema.parse(data).data;

export const getSidebarQueryKey = (orgId: string) =>
  ['sidebar', orgId] as const;

export function useSidebar(orgId: string, options?: { enabled?: boolean }) {
  return useQuery({
    queryKey: getSidebarQueryKey(orgId),
    queryFn: async () =>
      normalizeSidebar(
        await apiClient.get(`/sidebar/${orgId}/sidebar`),
      ),
    enabled: (options?.enabled ?? true) && orgId !== '',
    staleTime: 60_000,
    refetchOnWindowFocus: true,
  });
}

/**
 * Whether the module's sidebar option is visible to the caller.
 *
 * `moduleKey` is the sidebar option name (camelCase module key, e.g.
 * `"salesInvoice"`, `"vendorBill"`, `"customerPayment"` — the `name` field
 * of a `SidebarOptionDto`, derived from the module registry in
 * `packages/contracts/src/sidebar/constants.ts`).
 */
export function sidebarHasOption(
  sidebar: SidebarDto,
  moduleKey: SidebarOptionName,
): boolean {
  return sidebar.some((heading) =>
    heading.options.some((option) => option.name === moduleKey),
  );
}
