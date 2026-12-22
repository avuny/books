#!/usr/bin/env node
/* global console, process */
/**
 * #1265 guards. Both are about the same mistake: a mobile call that does not name the server
 * module it is mounted under.
 *
 * The client prefixes `EXPO_PUBLIC_API_URL` (which carries `/api`) and nothing else, so a path
 * like `/organizations/{orgId}/items` goes to a mount that does not exist while the server mounts
 * items at `/item/organizations/{orgId}/items`. The screen renders an empty list and nothing in
 * the app says why. 42 call sites shipped that way.
 *
 * 1. `MODULE_ROOTS` in `src/api/client.ts` must equal the mounts `apps/server/src/api/routes.ts`
 *    actually declares, so the list cannot drift from the server it mirrors.
 * 2. No call in `src` may name a path the server does not serve. A first segment that is not a
 *    mount is one shape of that; `/organizations/<id>/<segment>` is the other and the one #1265 is
 *    actually made of, because `/organizations` IS a mount - so the segment after the org id has to
 *    be a subroute the `/organizations` mounts really serve. Checking only the first segment let
 *    every one of the 42 sites pass silently (agent-028's review of #2001, 7935818061).
 *
 * A negative self-check runs before the scan: the checker must flag `/organizations/org-1/items`
 * and must not flag `/organizations/org-1/workspace`, so a checker that stops catching the defect
 * fails here rather than reporting a clean tree.
 *
 * This is a script rather than a vitest case because it reads files, and this package typechecks
 * without Node's types. `pnpm test` runs it after vitest.
 */
import { readFileSync, readdirSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const mobileRoot = join(dirname(fileURLToPath(import.meta.url)), '..');
const repoRoot = join(mobileRoot, '..', '..');
const serverApi = join(repoRoot, 'apps/server/src/api');

const walk = (dir) =>
  readdirSync(dir, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => join(entry.parentPath, entry.name));

const serverMounts = () => {
  const source = readFileSync(join(serverApi, 'routes.ts'), 'utf8');
  const mounts = [...source.matchAll(/app\.route\("([^"]*)"/g)].map((match) => match[1]);
  return [...new Set(mounts.filter((mount) => mount !== '/'))].sort();
};

/**
 * The subroutes the `/organizations` mounts serve, from the modules mounted there: navigation,
 * organization and workspace (`routes.ts:213/217/262`). Only those three, deliberately - scanning
 * every module would let `/item`'s own `/{orgId}/items` path launder `/organizations/<id>/items`.
 */
const organizationsSubroutes = () => {
  const segments = new Set();
  for (const module of ['navigation', 'organization', 'workspace']) {
    const dir = join(serverApi, 'modules', module);
    for (const file of walk(dir)) {
      if (!/\.ts$/.test(file) || /\.(test|spec|int\.test)\.ts$/.test(file)) continue;
      const source = readFileSync(file, 'utf8');
      for (const match of source.matchAll(/path:\s*["'`]\/(?:\{orgId\}|:orgId)\/([A-Za-z0-9_-]+)/g)) {
        segments.add(match[1]);
      }
      for (const match of source.matchAll(/["'`]\/(?:\{orgId\}|:orgId)\/([A-Za-z0-9_-]+)/g)) {
        segments.add(match[1]);
      }
    }
  }
  return segments;
};

const clientRoots = () => {
  const source = readFileSync(join(mobileRoot, 'src/api/client.ts'), 'utf8');
  const block = source.match(/export const MODULE_ROOTS = \[([\s\S]*?)\] as const;/);
  if (!block) throw new Error('MODULE_ROOTS not found in src/api/client.ts');
  return [...block[1].matchAll(/'([^']+)'/g)].map((match) => match[1]).sort();
};

/** What is wrong with one call path, or null when the server serves it. */
const pathProblem = (path, mounts, orgSubroutes) => {
  if (!path.startsWith('/')) return null;
  const [, first, orgId, sub] = path.split('/');
  if (!first) return null;
  if (!mounts.has(`/${first}`)) {
    return `/${first} is not a server mount - the call needs its module root`;
  }
  // `/organizations` is a mount, and it is where #1265's 42 sites live: the segment after the org
  // id has to be one of the subroutes those mounts serve.
  if (first === 'organizations' && orgId && sub && !orgSubroutes.has(sub)) {
    return `/${first}/<org>/${sub} is not a subroute the /organizations mounts serve - this is the #1265 shape (missing module root)`;
  }
  return null;
};

const declared = serverMounts();
const listed = clientRoots();
const orgSubroutes = organizationsSubroutes();
const problems = [];

// Negative self-check first: a checker that stopped catching the defect would report a clean tree.
const selfChecks = [
  ['/organizations/org-1/items', true],
  ['/organizations/org-1/sales-orders', true],
  ['/organizations/org-1/workspace', false],
  ['/organizations/org-1/navigation', false],
  ['/items/organizations/org-1/items', true],
  ['/item/organizations/org-1/items', false],
  ['/organizations/org-1', false],
];
for (const [path, shouldFlag] of selfChecks) {
  const flagged = pathProblem(path, new Set(declared), orgSubroutes) !== null;
  if (flagged !== shouldFlag) {
    problems.push(
      `self-check: ${path} ${flagged ? 'is flagged' : 'passes'} but should ${shouldFlag ? 'be flagged' : 'pass'}`,
    );
  }
}

const missing = declared.filter((mount) => !listed.includes(mount));
const extra = listed.filter((mount) => !declared.includes(mount));
if (missing.length) problems.push(`MODULE_ROOTS is missing server mounts: ${missing.join(', ')}`);
if (extra.length) problems.push(`MODULE_ROOTS names mounts the server does not declare: ${extra.join(', ')}`);

const mounts = new Set(declared);
for (const file of walk(join(mobileRoot, 'src'))) {
  if (!/\.tsx?$/.test(file) || /\.test\.tsx?$/.test(file)) continue;
  const source = readFileSync(file, 'utf8');
  const calls = [
    ...source.matchAll(/apiClient\.(?:get|post)\(\s*[`'"]([^`'"]*)/g),
    ...source.matchAll(/modulePath\(\s*'([^']*)'/g),
  ];
  for (const call of calls) {
    const problem = pathProblem(call[1], mounts, orgSubroutes);
    if (problem) problems.push(`${relative(repoRoot, file)}: ${call[1]} - ${problem}`);
  }
}

if (problems.length) {
  console.error('module roots (#1265):');
  for (const problem of problems) console.error(`  - ${problem}`);
  process.exit(1);
}

console.log(
  `module roots (#1265): ${listed.length} mounts match the server, /organizations serves ${[...orgSubroutes].sort().join('/')}, and no call names a path the server does not serve`,
);
