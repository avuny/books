import { describe, expect, it, vi } from 'vitest';

// The real client throws without EXPO_PUBLIC_API_URL; mock it the
// same way powersync.test.ts does. ApiError shape is preserved so
// the retry rule is exercised against the real class contract.
vi.mock('../../api/client', () => {
  class ApiError extends Error {
    status: number;
    constructor(method: string, path: string, status: number) {
      super(`${method} ${path} failed with ${status}`);
      this.name = 'ApiError';
      this.status = status;
    }
  }
  return { ApiError, apiClient: { get: vi.fn() } };
});

import { ApiError } from '../../api/client';
import {
  fetchModeWorkspace,
  parseModeWorkspace,
  shouldRetryWorkspace,
  workspaceErrorEvictsCache,
  workspacePath,
} from './workspace-api';

const EMPTY_RESPONSE = {
  orgId: 'org-1',
  applications: [],
  globals: [],
  selectedModeId: '',
  fallbackApplied: false,
  availableModes: [],
  widgets: [],
  version: 0,
};

describe('workspace adapter (#623 slice 1)', () => {
  it('requests platform=mobile and the mode only when asked', () => {
    expect(workspacePath('org-1')).toBe(
      '/organizations/org-1/workspace?platform=mobile',
    );
    expect(workspacePath('org-1', 'sales')).toBe(
      '/organizations/org-1/workspace?platform=mobile&mode=sales',
    );
    expect(workspacePath('org/1')).toContain('/organizations/org%2F1/');
  });

  it('fetches through the injected getter and parses the response', async () => {
    const paths: string[] = [];
    const data = await fetchModeWorkspace('org-1', 'sales', async (path) => {
      paths.push(path);
      return EMPTY_RESPONSE;
    });
    expect(paths).toEqual(['/organizations/org-1/workspace?platform=mobile&mode=sales']);
    expect(data.availableModes).toEqual([]);
    expect(data.selectedModeId).toBe('');
  });

  it('rejects a malformed response instead of rendering it', () => {
    expect(() => parseModeWorkspace({ availableModes: 'nope' })).toThrow();
    expect(() => parseModeWorkspace(null)).toThrow();
  });

  it('403/404 evict the navigation cache, transients keep it', () => {
    expect(workspaceErrorEvictsCache(new ApiError('GET', '/x', 403))).toBe(true);
    expect(workspaceErrorEvictsCache(new ApiError('GET', '/x', 404))).toBe(true);
    expect(workspaceErrorEvictsCache(new ApiError('GET', '/x', 500))).toBe(false);
    expect(workspaceErrorEvictsCache(new Error('offline'))).toBe(false);
  });

  it('never retries 403/404, retries transients twice', () => {
    expect(shouldRetryWorkspace(0, new ApiError('GET', '/x', 403))).toBe(false);
    expect(shouldRetryWorkspace(0, new ApiError('GET', '/x', 404))).toBe(false);
    expect(shouldRetryWorkspace(0, new ApiError('GET', '/x', 500))).toBe(true);
    expect(shouldRetryWorkspace(2, new ApiError('GET', '/x', 500))).toBe(false);
    expect(shouldRetryWorkspace(0, new Error('offline'))).toBe(true);
  });
});
