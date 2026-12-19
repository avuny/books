import AsyncStorage from '@react-native-async-storage/async-storage';

/**
 * Thin wrapper over AsyncStorage (#623 slice 4, coordinator ruling
 * board #1659 comment 7862121890 item 4): the non-secret,
 * presentation-only store. Tokens and secrets stay in
 * expo-secure-store (`src/lib/auth/secure-store.ts`); nothing
 * sensitive may be written through this wrapper. Same
 * get/set/remove shape as `secureStore`, plus `keys()` so a
 * feature can sweep its own key prefix (logout / organisation
 * switch eviction) without touching anyone else's entries.
 */
export const asyncStorage = {
  get: (key: string) => AsyncStorage.getItem(key),
  set: (key: string, value: string) => AsyncStorage.setItem(key, value),
  remove: (key: string) => AsyncStorage.removeItem(key),
  keys: async (): Promise<readonly string[]> => AsyncStorage.getAllKeys(),
};
