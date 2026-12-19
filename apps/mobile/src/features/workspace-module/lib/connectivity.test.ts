import { describe, expect, it } from 'vitest';
import {
  createConnectivityMonitor,
  initialConnectivityState,
  reduceConnectivity,
  type ConnectivityState,
} from './connectivity';

/** #623 slice 2 — reconnect fires once, flapping is debounced. */
function run(events: Parameters<typeof reduceConnectivity>[1][]) {
  let state: ConnectivityState = initialConnectivityState;
  const effects: string[] = [];
  for (const event of events) {
    const next = reduceConnectivity(state, event, 1000);
    state = next.state;
    effects.push(...next.effects);
  }
  return { state, effects };
}

describe('connectivity reducer (#623 slice 2)', () => {
  it('first online event is not a reconnect', () => {
    expect(run([{ type: 'network', online: true, now: 0 }]).effects).toEqual([]);
  });

  it('offline -> settled online fires exactly one reconnect', () => {
    const { effects } = run([
      { type: 'network', online: true, now: 0 },
      { type: 'network', online: false, now: 10 },
      { type: 'network', online: true, now: 20 },
      { type: 'tick', now: 500 },
      { type: 'tick', now: 1020 },
      { type: 'tick', now: 2000 },
      { type: 'network', online: true, now: 3000 },
    ]);
    expect(effects).toEqual(['went-offline', 'reconnected']);
  });

  it('flap inside the stable window fires nothing', () => {
    const { effects } = run([
      { type: 'network', online: false, now: 0 },
      { type: 'network', online: true, now: 10 },
      { type: 'network', online: false, now: 500 },
      { type: 'tick', now: 5000 },
    ]);
    expect(effects).toEqual([]);
  });

  it('online -> offline never reconnects', () => {
    const { effects } = run([
      { type: 'network', online: true, now: 0 },
      { type: 'network', online: false, now: 10 },
    ]);
    expect(effects).toEqual(['went-offline']);
  });
});

describe('connectivity monitor (#623 slice 2)', () => {
  it('invalidates via onReconnect once per settled transition', () => {
    let listener: ((online: boolean) => void) | undefined;
    let timerFn: (() => void) | undefined;
    let clock = 0;
    const reconnects: number[] = [];
    const seen: boolean[] = [];
    const stop = createConnectivityMonitor({
      subscribe: (fn) => {
        listener = fn;
        return () => {
          listener = undefined;
        };
      },
      onReconnect: () => reconnects.push(clock),
      onOnlineChange: (online) => seen.push(online),
      now: () => clock,
      schedule: (fn) => {
        timerFn = fn;
        return () => {
          timerFn = undefined;
        };
      },
    });

    listener?.(true);
    clock = 10;
    listener?.(false);
    clock = 20;
    listener?.(true);
    expect(reconnects).toEqual([]);
    clock = 1020;
    timerFn?.();
    expect(reconnects).toEqual([1020]);
    expect(seen).toEqual([true, false, true]);
    stop();
    expect(listener).toBeUndefined();
  });
});
