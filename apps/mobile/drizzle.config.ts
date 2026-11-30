import type { Config } from 'drizzle-kit';

export default {
  dialect: 'sqlite',
  out: './src/lib/db/migrations',
  schema: './src/lib/db/schema.ts',
} satisfies Config;
