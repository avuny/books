import { useQuery } from '@tanstack/react-query';
import { apiClient, modulePath } from '../../api/client';

/**
 * Only this file knows the generated / hand-written API client.
 * Mirrors apps/web/src/features/item-module/item-api.ts.
 * Reads go to local SQLite first when offline — see src/lib/sync.
 * This hook is the online path; offline reads are in src/lib/db.
 *
 * Every path names its server module root (#1265): the server mounts items at `/item`, so a bare
 * `/organizations/{orgId}/items` went to a mount that does not exist and the tab rendered an empty
 * list. `modulePath` refuses a root the server does not mount.
 */
export function useListItems(orgId: string) {
  return useQuery({
    queryKey: ['items', orgId],
    queryFn: () => apiClient.get(modulePath('/item', `/organizations/${orgId}/items`)),
  });
}

export function useGetItem(orgId: string, itemId: string) {
  return useQuery({
    queryKey: ['items', orgId, itemId],
    queryFn: () =>
      apiClient.get(
        modulePath('/item', `/organizations/${orgId}/items/${itemId}`),
      ),
  });
}
