import { readFileSync } from 'node:fs';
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
  test: {
    setupFiles: ['./vitest.setup.ts'],
  },
});
