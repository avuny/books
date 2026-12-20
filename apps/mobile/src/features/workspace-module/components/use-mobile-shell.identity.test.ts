// @vitest-environment jsdom
import { createElement, type ReactNode } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, cleanup, renderHook, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ModeWorkspaceResponse } from '@avuny/contracts/navigation';
import type { MobileShellModel, MobileShellPresentation } from '../types';
import {
  writeNavigationCache,
  type NavigationCacheStorage,
} from '../lib/navigation-cache';
import { useMobileShell } from './use-mobile-shell';

/**
 * #623 slice 4 cure (agent-002 review on PR #1823): mounted
 * regression test proving an identity change never renders the
 * previous identity's response while the incoming request is
 * pending — neither the live query's previous data nor the
 * persisted navigation cache. Scoping must hold on the
 * identity-changing render itself, which is recorded in
 * `renders` before any effect (storage eviction included) runs.
 *
 * The pure derivation is mocked to echo which response reached
 * the model: on today's catalog no destination passes the
 * slice-0 dual gate, so the real model is invisible for every
 * response and could not distinguish them. Derivation itself is
 * pinned by mobile-shell-state.test.ts; what is under test here
 * is what the container hands it.
 */
const mocks = vi.hoisted(() => ({
  session: null as { userId: string; orgId: string; accessToken: string } | null,
  get: vi.fn<(path: string) => Promise<unknown>>(),
}));

vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key: string) => key, i18n: { language: 'en' } }),
}));
vi.mock('../../../lib/auth/session', () => ({
  useSession: () => ({ session: mocks.session }),
}));
vi.mock('../../../api/client', () => {
  class ApiError extends Error {
    status: number;
    constructor(method: string, path: string, status: number) {
      super(`${method} ${path} failed with ${status}`);
      this.name = 'ApiError';
      this.status = status;
    }
  }
  return { ApiError, apiClient: { get: mocks.get } };
});
vi.mock('../lib/mobile-shell-state', () => ({
  deriveMobileShellModel: (
    data: ModeWorkspaceResponse | undefined,
    options?: {
      selectedModeIdOverride?: string;
      presentation?: MobileShellPresentation;
    },
  ): MobileShellModel =>
    data
      ? {
          visible: true,
          modes: [],
          // Echo: "<response marker>:<derived mode>".
          selectedModeId: `${data.availableModes[0]?.label ?? ''}:${
            options?.selectedModeIdOverride ?? data.selectedModeId
          }`,
          primaries: [],
          moreSections: [],
          globals: [],
          fallbackApplied: false,
          presentation: options?.presentation ?? { source: 'live' },
        }
      : { visible: false },
}));

function response(orgId: string, marker: string): ModeWorkspaceResponse {
  const mode = (modeId: string) => ({
    modeId,
    label: marker,
    icon: 'box',
    layout: 'standard',
    applicationKey: 'general',
    versionId: 'v1',
    isDefault: modeId === 'inventory',
    sections: [],
  });
  return {
    orgId,
    applications: [],
    globals: [],
    selectedModeId: 'inventory',
    fallbackApplied: false,
    availableModes: [mode('inventory'), mode('sales')],
    widgets: [],
    version: 1,
  };
}

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((res) => {
    resolve = res;
  });
  return { promise, resolve };
}

function fakeStorage(): NavigationCacheStorage {
  const store = new Map<string, string>();
  return {
    get: async (key) => store.get(key) ?? null,
    set: async (key, value) => {
      store.set(key, value);
    },
    remove: async (key) => {
      store.delete(key);
    },
    keys: async () => [...store.keys()],
  };
}

function renderShell(storage: NavigationCacheStorage) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { gcTime: Infinity } },
  });
  // One entry per render: the echoed marker, or undefined when
  // the model is invisible. Recorded during render, so the
  // identity-changing render is captured before effects run.
  const renders: (string | undefined)[] = [];
  const wrapper = ({ children }: { children: ReactNode }) =>
    createElement(QueryClientProvider, { client: queryClient }, children);
  const hook = renderHook(
    () => {
      const shell = useMobileShell({ navigationCacheStorage: storage });
      renders.push(
        shell.model.visible ? shell.model.selectedModeId : undefined,
      );
      return shell;
    },
    { wrapper },
  );
  return { ...hook, renders, queryClient };
}

beforeEach(() => {
  mocks.session = null;
  mocks.get.mockReset();
});

afterEach(() => {
  cleanup();
});

describe('useMobileShell identity scoping (#623 slice 4 cure)', () => {
  it('member switch in the same org never renders the previous live response while pending', async () => {
    const incoming = deferred<unknown>();
    mocks.get
      .mockResolvedValueOnce(response('org-1', 'member-a'))
      .mockReturnValue(incoming.promise);
    mocks.session = { userId: 'member-1', orgId: 'org-1', accessToken: 'a' };
    const { result, rerender, renders, queryClient } = renderShell(
      fakeStorage(),
    );
    await waitFor(() =>
      expect(result.current.model).toMatchObject({
        visible: true,
        selectedModeId: 'member-a:inventory',
      }),
    );

    const mark = renders.length;
    mocks.session = { userId: 'member-2', orgId: 'org-1', accessToken: 'b' };
    rerender();

    // The identity-changing render itself, and every render
    // while member-2's request is pending, must not carry
    // member-1's response — same org, so an org check alone
    // would not catch this.
    expect(renders.slice(mark)).not.toContain('member-a:inventory');
    expect(result.current.model.visible).toBe(false);
    expect(result.current.isStalePresentation).toBe(false);
    await waitFor(() => expect(mocks.get).toHaveBeenCalledTimes(2));
    expect(renders.slice(mark)).not.toContain('member-a:inventory');
    expect(result.current.model.visible).toBe(false);
    // The incoming query is bound to the incoming member + org.
    expect(
      queryClient
        .getQueryCache()
        .getAll()
        .map((query) => query.queryKey),
    ).toContainEqual(['mode-workspace', 'member-2', 'org-1', null, 'en']);

    await act(async () => {
      incoming.resolve(response('org-1', 'member-b'));
    });
    await waitFor(() =>
      expect(result.current.model).toMatchObject({
        visible: true,
        selectedModeId: 'member-b:inventory',
      }),
    );
    expect(renders.slice(mark)).not.toContain('member-a:inventory');
  });

  it('organisation switch never renders the previous cached response while pending', async () => {
    const storage = fakeStorage();
    await writeNavigationCache(
      storage,
      'member-1',
      'org-1',
      response('org-1', 'org-a-cache'),
    );
    const incoming = deferred<unknown>();
    mocks.get.mockReturnValue(incoming.promise);
    mocks.session = { userId: 'member-1', orgId: 'org-1', accessToken: 'a' };
    const { result, rerender, renders } = renderShell(storage);
    // Live request pending: the persisted cache renders, stale.
    await waitFor(() =>
      expect(result.current.model).toMatchObject({
        visible: true,
        selectedModeId: 'org-a-cache:inventory',
      }),
    );
    expect(result.current.isStalePresentation).toBe(true);

    const mark = renders.length;
    mocks.session = { userId: 'member-1', orgId: 'org-2', accessToken: 'a' };
    rerender();

    expect(renders.slice(mark)).not.toContain('org-a-cache:inventory');
    expect(result.current.model.visible).toBe(false);
    expect(result.current.isStalePresentation).toBe(false);
    await waitFor(() =>
      expect(mocks.get).toHaveBeenCalledWith(
        expect.stringContaining('/organizations/org-2/'),
      ),
    );
    expect(renders.slice(mark)).not.toContain('org-a-cache:inventory');
    expect(result.current.model.visible).toBe(false);

    await act(async () => {
      incoming.resolve(response('org-2', 'org-b'));
    });
    await waitFor(() =>
      expect(result.current.model).toMatchObject({
        visible: true,
        selectedModeId: 'org-b:inventory',
      }),
    );
    expect(renders.slice(mark)).not.toContain('org-a-cache:inventory');
  });

  it('mode switch within the same identity keeps the previous presentation', async () => {
    const incoming = deferred<unknown>();
    mocks.get
      .mockResolvedValueOnce(response('org-1', 'member-a'))
      .mockReturnValue(incoming.promise);
    mocks.session = { userId: 'member-1', orgId: 'org-1', accessToken: 'a' };
    const { result } = renderShell(fakeStorage());
    await waitFor(() =>
      expect(result.current.model).toMatchObject({
        visible: true,
        selectedModeId: 'member-a:inventory',
      }),
    );

    act(() => {
      result.current.selectMode('sales');
    });
    // Same member + org: previous response derives the new mode
    // while its request is pending, labelled stale.
    await waitFor(() =>
      expect(result.current.model).toMatchObject({
        visible: true,
        selectedModeId: 'member-a:sales',
      }),
    );
    expect(result.current.isStalePresentation).toBe(true);
  });
});
