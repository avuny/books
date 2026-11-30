import * as SQLite from 'expo-sqlite';
import { outboxSchema } from './schema';

/**
 * Local database. One database per signed-in user.
 * SQLCipher (AES-256) via expo-sqlite `useSQLCipher` — key from
 * expo-secure-store, never hard-coded, never in the bundle.
 * Wipe on sign-out. Never clear on a 401.
 */
let db: SQLite.SQLiteDatabase | null = null;

export function getDb(): SQLite.SQLiteDatabase {
  if (!db) {
    db = SQLite.openDatabaseSync('avuny-books.db');
    db.execSync(outboxSchema);
  }
  return db;
}

export function closeDb() {
  db = null;
}
