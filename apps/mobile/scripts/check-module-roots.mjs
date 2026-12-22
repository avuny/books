#!/usr/bin/env node
/* global console, process */
/**
 * #1265 guards. Two checks, both about the same mistake: a mobile call that does not name the
 * server module it is mounted under.
 *
 * The client prefixes `EXPO_PUBLIC_API_URL` (which carries `/api`) and nothing else, so a path
 * like `/organizations/{orgId}/items` goes to a mount that does not exist while the server mounts
 * items at `/item/organizations/{orgId}/items`. The screen renders an empty list and nothing in
 * the app says why. 42 call sites shipped that way.
 *
 * 1. `MODULE_ROOTS` in `src/api/client.ts` must equal the mounts `apps/server/src/api/routes.ts`
 *    actually declares, so the list cannot drift from the server it mirrors.
 * 2. No call in `src` may name a first segment that is not one of those mounts.
 *
 * This is a script rather than a vitest case because it reads files, and this package typechecks
 * without Node's types. `pnpm test` runs it after vitest.
 */
import { readFileSync, readdirSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const mobileRoot = join(dirname(fileURLToPath(import.meta.url)), '..');
const repoRoot = join(mobileRoot, '..', '..');

const serverMounts = () => {
  const source = readFileSync(join(repoRoot, 'apps/server/src/api/routes.ts'), 'utf8');
  const mounts = [...source.matchAll(/app\.route\("([^"]*)"/g)].map((match) => match[1]);
  return [...new Set(mounts.filter((mount) => mount !== '/'))].sort();
};

const clientRoots = () => {
  const source = readFileSync(join(mobileRoot, 'src/api/client.ts'), 'utf8');
  const block = source.match(/export const MODULE_ROOTS = \[([\s\S]*?)\] as const;/);
  if (!block) throw new Error('MODULE_ROOTS not found in src/api/client.ts');
  return [...block[1].matchAll(/'([^']+)'/g)].map((match) => match[1]).sort();
};

const sourceFiles = (dir) =>
  readdirSync(dir, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => join(entry.parentPath, entry.name))
    .filter((file) => /\.tsx?$/.test(file) && !/\.test\.tsx?$/.test(file));

const problems = [];

const declared = serverMounts();
const listed = clientRoots();
const missing = declared.filter((mount) => !listed.includes(mount));
const extra = listed.filter((mount) => !declared.includes(mount));
if (missing.length) problems.push(`MODULE_ROOTS is missing server mounts: ${missing.join(', ')}`);
if (extra.length) problems.push(`MODULE_ROOTS names mounts the server does not declare: ${extra.join(', ')}`);

const mounts = new Set(declared);
for (const file of sourceFiles(join(mobileRoot, 'src'))) {
  const source = readFileSync(file, 'utf8');
  const calls = [
    ...source.matchAll(/apiClient\.(?:get|post)\(\s*[`'"]([^`'"]*)/g),
    ...source.matchAll(/modulePath\(\s*'([^']*)'/g),
  ];
  for (const call of calls) {
    const path = call[1];
    if (!path.startsWith('/')) continue;
    const root = path.split('/').filter(Boolean)[0];
    if (!root || !mounts.has(`/${root}`)) {
      problems.push(`${relative(repoRoot, file)}: ${path} - /${root} is not a server mount (#1265)`);
    }
  }
}

if (problems.length) {
  console.error('module roots (#1265):');
  for (const problem of problems) console.error(`  - ${problem}`);
  process.exit(1);
}

console.log(`module roots (#1265): ${listed.length} mounts match the server, no call names an unknown one`);
