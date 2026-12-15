/**
 * Test stub for `expo-secure-store` (#1457).
 *
 * `src/lib/sync/powersync.ts` reaches the key store through `./db-key`, and the real module imports
 * `react-native`, whose source is Flow and which vitest refuses to parse ("Flow is not supported").
 * Nothing headless exercises the keychain; the tests that care mock the app's own module above it.
 */
const memory = new Map<string, string>();

export async function getItemAsync(key: string): Promise<string | null> {
  return memory.get(key) ?? null;
}

export async function setItemAsync(key: string, value: string): Promise<void> {
  memory.set(key, value);
}

export async function deleteItemAsync(key: string): Promise<void> {
  memory.delete(key);
}

export default { getItemAsync, setItemAsync, deleteItemAsync };
