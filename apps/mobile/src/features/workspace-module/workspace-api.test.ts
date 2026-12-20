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
  modeWorkspaceQueryKey,
  parseModeWorkspace,
  scopedWorkspacePlaceholder,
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

  it('binds the query key to member + organisation + mode', () => {
    expect(modeWorkspaceQueryKey('member-1', 'org-1', 'sales')).toEqual([
      'mode-workspace',
      'member-1',
      'org-1',
      'sales',
      null,
    ]);
    // A different member in the same org is a different query.
    expect(modeWorkspaceQueryKey('member-2', 'org-1', 'sales')).not.toEqual(
      modeWorkspaceQueryKey('member-1', 'org-1', 'sales'),
    );
  });

  it('binds the query key to locale so a language switch refetches labels (#1286)', () => {
    // Server-localised destination labels differ per locale, so the
    // Arabic query must never be served the English cache entry.
    expect(modeWorkspaceQueryKey('member-1', 'org-1', 'sales', 'ar')).toEqual([
      'mode-workspace',
      'member-1',
      'org-1',
      'sales',
      'ar',
    ]);
    expect(modeWorkspaceQueryKey('member-1', 'org-1', 'sales', 'ar')).not.toEqual(
      modeWorkspaceQueryKey('member-1', 'org-1', 'sales', 'en'),
    );
  });

  it('placeholder: previous data only within the same identity', () => {
    const previous = { ...EMPTY_RESPONSE, selectedModeId: 'inventory' };
    const previousKey = modeWorkspaceQueryKey('member-1', 'org-1', 'inventory');
    // Mode switch, same member + org: previous presentation kept.
    expect(
      scopedWorkspacePlaceholder({
        memberId: 'member-1',
        orgId: 'org-1',
        previousData: previous,
        previousQueryKey: previousKey,
      }),
    ).toBe(previous);
    // Member switch in the same org: rejected before render.
    expect(
      scopedWorkspacePlaceholder({
        memberId: 'member-2',
        orgId: 'org-1',
        previousData: previous,
        previousQueryKey: previousKey,
      }),
    ).toBeUndefined();
    // Organisation switch: rejected.
    expect(
      scopedWorkspacePlaceholder({
        memberId: 'member-1',
        orgId: 'org-2',
        previousData: previous,
        previousQueryKey: previousKey,
      }),
    ).toBeUndefined();
    // Logout (no identity): rejected.
    expect(
      scopedWorkspacePlaceholder({
        memberId: undefined,
        orgId: undefined,
        previousData: previous,
        previousQueryKey: previousKey,
      }),
    ).toBeUndefined();
    // A cached response for another org is never a placeholder.
    expect(
      scopedWorkspacePlaceholder({
        memberId: 'member-1',
        orgId: 'org-2',
        cached: previous,
      }),
    ).toBeUndefined();
    expect(
      scopedWorkspacePlaceholder({
        memberId: 'member-1',
        orgId: 'org-1',
        cached: previous,
      }),
    ).toBe(previous);
  });

  it('never retries 403/404, retries transients twice', () => {
    expect(shouldRetryWorkspace(0, new ApiError('GET', '/x', 403))).toBe(false);
    expect(shouldRetryWorkspace(0, new ApiError('GET', '/x', 404))).toBe(false);
    expect(shouldRetryWorkspace(0, new ApiError('GET', '/x', 500))).toBe(true);
    expect(shouldRetryWorkspace(2, new ApiError('GET', '/x', 500))).toBe(false);
    expect(shouldRetryWorkspace(0, new Error('offline'))).toBe(true);
  });
});
