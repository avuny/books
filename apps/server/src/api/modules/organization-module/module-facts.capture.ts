import type { ModuleInUseBlocker } from "@avuny/entitlements"
import type { ProductModuleKey } from "@avuny/contracts/modules"

/**
 * The facts the capture harness registers so the modules screen can be photographed refusing a
 * switch-off (#979).
 *
 * It lives here, in the server, because the capture job runs the real server and the refusal has to
 * come from the same code path an owner's switch takes. It stays here rather than being added and
 * removed around a capture: an artifact of code that does not ship is not evidence, and a temporary
 * fact goes stale the first time someone touches the screen. With it registered, every capture run
 * shows the blocked state, so a regression in that list appears in the next artifact instead of
 * waiting to be noticed.
 *
 * Read only when `MODULE_FACTS_FIXTURE=capture` is set and `NODE_ENV` names a capture or dev
 * environment (`test` or `development`); see the guard in `module-facts.ts`, which refuses to boot in
 * any other environment that carries the flag, including one that never set `NODE_ENV`.
 */
export const CAPTURE_MODULE_FACTS: Partial<
  Record<ProductModuleKey, ModuleInUseBlocker[]>
> = {
  inventory: [
    {
      code: "MODULE_HAS_DOCUMENTS",
      message: "This organization holds 128 inventory documents.",
    },
  ],
}
