#!/usr/bin/env node
/**
 * Regenerate `src/routeTree.gen.ts` without starting Vite.
 *
 * The TanStack router plugin normally writes this file while `vite` runs (dev
 * or build), so a branch that adds route files cannot be typechecked until
 * something starts Vite. This script runs the same generator the plugin uses,
 * so `pnpm --filter @avuny/books-web routes:generate` is enough.
 *
 * The generated file is checked in. Never hand-edit it: run this instead.
 */
import { dirname, resolve } from "node:path"
import { fileURLToPath } from "node:url"
import { Generator, getConfig } from "@tanstack/router-generator"

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..")
const config = getConfig({ target: "react" }, root)

await new Generator({ config, root }).run()
