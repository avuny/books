/**
 * Connectivity transitions for offline continuity (#623 slice 2).
 *
 * Pure reducer + an injected-subscribe monitor: this module knows
 * no platform API. The app provider feeds it the platform network
 * listener and, on a settled offline -> online transition,
 * invalidates only the mode-workspace query (refetch, never
 * clear) and tells the query client's online manager. It never
 * starts any background data work — reconnect here refreshes
 * navigation presentation only.
 *
 * Flapping is debounced: online must hold for the stable window
 * (proposed default 1s) before a reconnect fires, and going back
 * offline inside the window cancels it.
 */
export const CONNECTIVITY_STABLE_ONLINE_MS = 1000;

export interface ConnectivityState {
  /** Last settled/observed online value; undefined until first event. */
  online: boolean | undefined;
  /** When an offline -> online transition started settling. */
  pendingOnlineSince: number | undefined;
}

export const initialConnectivityState: ConnectivityState = {
  online: undefined,
  pendingOnlineSince: undefined,
};

export type ConnectivityEvent =
  | { type: 'network'; online: boolean; now: number }
  | { type: 'tick'; now: number };

export type ConnectivityEffect = 'reconnected' | 'went-offline';

export function reduceConnectivity(
  state: ConnectivityState,
  event: ConnectivityEvent,
  stableOnlineMs: number = CONNECTIVITY_STABLE_ONLINE_MS,
): { state: ConnectivityState; effects: ConnectivityEffect[] } {
  if (event.type === 'tick') {
    if (
      state.pendingOnlineSince !== undefined &&
      event.now - state.pendingOnlineSince >= stableOnlineMs
    ) {
      return {
        state: { online: true, pendingOnlineSince: undefined },
        effects: ['reconnected'],
      };
    }
    return { state, effects: [] };
  }

  if (!event.online) {
    const wasOnline =
      state.online === true && state.pendingOnlineSince === undefined;
    return {
      state: { online: false, pendingOnlineSince: undefined },
      effects: wasOnline ? ['went-offline'] : [],
    };
  }

  // Online. Only a transition out of a known offline state is a
  // reconnect; the first-ever online event settles immediately
  // with no effect (nothing to refresh yet).
  if (state.online === undefined) {
    return {
      state: { online: true, pendingOnlineSince: undefined },
      effects: [],
    };
  }
  if (state.online === true && state.pendingOnlineSince === undefined) {
    return { state, effects: [] };
  }
  if (state.pendingOnlineSince !== undefined) {
    // Still settling; a tick at/after the window fires it.
    return reduceConnectivity(state, { type: 'tick', now: event.now }, stableOnlineMs);
  }
  return {
    state: { online: true, pendingOnlineSince: event.now },
    effects: [],
  };
}

export interface ConnectivityMonitorOptions {
  /** Subscribe to online booleans; returns an unsubscribe. */
  subscribe: (listener: (online: boolean) => void) => () => void;
  /** Fired once per settled offline -> online transition. */
  onReconnect: () => void;
  /** Every observed online value (for the query online manager). */
  onOnlineChange?: (online: boolean) => void;
  stableOnlineMs?: number;
  now?: () => number;
  schedule?: (fn: () => void, ms: number) => () => void;
}

/**
 * Wire a platform subscription through the reducer. The settle
 * timer is injectable so tests drive it without real waiting.
 */
export function createConnectivityMonitor(
  options: ConnectivityMonitorOptions,
): () => void {
  const stableOnlineMs =
    options.stableOnlineMs ?? CONNECTIVITY_STABLE_ONLINE_MS;
  const now = options.now ?? Date.now;
  const schedule =
    options.schedule ??
    ((fn: () => void, ms: number) => {
      const timer = setTimeout(fn, ms);
      return () => clearTimeout(timer);
    });

  let state = initialConnectivityState;
  let cancelTimer: (() => void) | undefined;

  const dispatch = (event: ConnectivityEvent) => {
    const next = reduceConnectivity(state, event, stableOnlineMs);
    state = next.state;
    if (state.pendingOnlineSince !== undefined && !cancelTimer) {
      cancelTimer = schedule(() => {
        cancelTimer = undefined;
        dispatch({ type: 'tick', now: now() });
      }, stableOnlineMs);
    }
    if (state.pendingOnlineSince === undefined && cancelTimer) {
      cancelTimer();
      cancelTimer = undefined;
    }
    for (const effect of next.effects) {
      if (effect === 'reconnected') options.onReconnect();
    }
  };

  const unsubscribe = options.subscribe((online) => {
    options.onOnlineChange?.(online);
    dispatch({ type: 'network', online, now: now() });
  });

  return () => {
    cancelTimer?.();
    cancelTimer = undefined;
    unsubscribe();
  };
}
