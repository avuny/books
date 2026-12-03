import { apiClient, ApiError } from './client';
import { createSyncApi, SyncApiError, type SyncApi } from '@avuny/sync';

/**
 * Thin adapter over the package's `createSyncApi`: the app's HTTP
 * client owns auth (Bearer token via `setAuthToken`) and the base
 * URL, and the app's `ApiError` is mapped onto the package's
 * `SyncApiError` (with `status`), which the sync logic checks
 * (409 in-flight, 503 not-configured, ...). The endpoint paths,
 * the idempotency header and the full surface doc live in
 * `@avuny/sync` (api.ts) — this file adds no sync semantics.
 */
async function guard<T>(
  method: string,
  path: string,
  promise: Promise<T>,
): Promise<T> {
  try {
    return await promise;
  } catch (err) {
    if (err instanceof ApiError) {
      throw new SyncApiError(method, path, err.status);
    }
    throw err;
  }
}

/** The sync API surface, bound to the app's HTTP client. */
export const syncApi: SyncApi = createSyncApi({
  get: (path) => guard('GET', path, apiClient.get(path)),
  post: (path, body, extraHeaders) =>
    guard('POST', path, apiClient.post(path, body, extraHeaders)),
});
