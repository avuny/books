import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

/**
 * Vitest-only config (Metro does not read this file).
 *
 * Drizzle migrations are `.sql` files imported by
 * src/lib/db/migrations/migrations.ts via babel-plugin-inline-import
 * — a Babel/Metro transform that Vite/vitest does not run. Without
 * this plugin, vitest tries to parse the SQL as JavaScript and
 * every test that imports the real db client fails. This plugin
 * inlines each `.sql` file as its raw string content, which is
 * exactly what the migrator expects (MigrationConfig.migrations
 * maps tag → SQL string).
 */
export default defineConfig({
  // #1457: native packages cannot be loaded headless. `@powersync/react-native` imports a file
  // without an extension, which vitest's resolver refuses (inlining the package instead makes
  // rolldown fail to parse it), and `expo-secure-store` pulls in `react-native`, whose source is
  // Flow and which vitest will not parse. `@react-native-async-storage/async-storage` (#623
  // slice 4) has the same react-native problem. All are replaced by test-only stubs; every test
  // that exercises either behaviour mocks the app's own module above them, so nothing asserted changes.
  // Exact keys, not a prefix, so a future subpath import fails loudly instead of silently stubbing.
  resolve: {
    alias: {
      '@powersync/react-native': fileURLToPath(
        new URL('./src/lib/sync/__tests__/powersync-react-native.stub.ts', import.meta.url),
      ),
      'expo-secure-store': fileURLToPath(
        new URL('./src/lib/sync/__tests__/expo-secure-store.stub.ts', import.meta.url),
      ),
      '@react-native-async-storage/async-storage': fileURLToPath(
        new URL('./src/lib/storage/__tests__/async-storage.stub.ts', import.meta.url),
      ),
    },
  },
  plugins: [
    {
      name: 'avuny-sql-inline',
      load(id) {
        if (id.endsWith('.sql')) {
          return `export default ${JSON.stringify(readFileSync(id, 'utf8'))};`;
        }
        return null;
      },
    },
  ],
});
