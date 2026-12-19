/**
 * Test stub for `@react-native-async-storage/async-storage`
 * (#623 slice 4), same pattern as the `expo-secure-store` stub
 * (#1457): the real module pulls in `react-native`, whose source
 * is Flow and which vitest will not parse. In-memory map with the
 * exact surface `src/lib/storage/async-storage.ts` uses, so tests
 * exercise the real adapter code above it.
 */
const memory = new Map<string, string>();

export function __resetAsyncStorageStub(): void {
  memory.clear();
}

export function __asyncStorageStubEntries(): [string, string][] {
  return [...memory.entries()];
}

const AsyncStorage = {
  getItem: async (key: string): Promise<string | null> =>
    memory.get(key) ?? null,
  setItem: async (key: string, value: string): Promise<void> => {
    memory.set(key, value);
  },
  removeItem: async (key: string): Promise<void> => {
    memory.delete(key);
  },
  getAllKeys: async (): Promise<string[]> => [...memory.keys()],
};

export default AsyncStorage;
