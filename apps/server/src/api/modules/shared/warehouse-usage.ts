import { logger } from "@avuny/logger"
import type { Tx } from "@avuny/db"

/**
 * What other modules (inventory, purchasing, sales, transfers) know about warehouses and
 * locations. The warehouse modules never read tables they do not own: each module registers a
 * provider and the registry unions the answers. When the usage state cannot be established —
 * no provider is registered, or a provider fails — the registry throws
 * WarehouseUsageUnavailableError and the write is refused with the usage-unavailable code:
 * an unknown usage state is never "unused", and a provider failure never impersonates stock
 * (#944). The provider's failure is logged here, with its name, so an ops problem is
 * diagnosable.
 */
export interface LocationUsage {
  /** Location ids holding a non-zero stock balance. */
  withStock: string[]
  /** Location ids referenced by an open document (e.g. a purchase order awaiting receipt). */
  withOpenDocuments: string[]
  /** Location ids ever referenced by stock history or documents (blocks hard delete). */
  withHistory: string[]
}

export interface WarehouseUsage {
  hasStock: boolean
  hasOpenDocuments: boolean
  /** Referenced by anything at all: history, documents, per-warehouse item settings... */
  isReferenced: boolean
}

export interface WarehouseUsageProvider {
  name: string
  locationUsage(orgId: string, locationIds: string[], tx?: Tx): Promise<LocationUsage>
  warehouseUsage(orgId: string, warehouseId: string, tx?: Tx): Promise<WarehouseUsage>
}

export interface WarehouseUsageRegistry {
  register(provider: WarehouseUsageProvider): void
  locationUsage(orgId: string, locationIds: string[], tx?: Tx): Promise<LocationUsage>
  warehouseUsage(orgId: string, warehouseId: string, tx?: Tx): Promise<WarehouseUsage>
}

const uniq = (ids: string[]) => [...new Set(ids)]

/**
 * Thrown when the usage of a warehouse or location cannot be established —
 * no provider is registered, or a provider failed. Callers must treat it as
 * "unknown" and refuse the write with the usage-unavailable code: an unknown
 * usage state is never "unused" (#944). The provider's own error is included
 * in the message and logged by the registry, so an ops problem is diagnosable
 * and never impersonates stock.
 */
export class WarehouseUsageUnavailableError extends Error {
  constructor(message: string) {
    super(message)
    this.name = "WarehouseUsageUnavailableError"
  }
}

export function createWarehouseUsageRegistry(): WarehouseUsageRegistry {
  const providers: WarehouseUsageProvider[] = []
  return {
    register(provider) {
      // Registering the same provider twice (hot reload, tests) must not double count.
      if (!providers.some((p) => p.name === provider.name)) providers.push(provider)
    },
    async locationUsage(orgId, locationIds, tx) {
      if (locationIds.length === 0) return { withStock: [], withOpenDocuments: [], withHistory: [] }
      if (providers.length === 0) {
        logger.error({ orgId }, "warehouse usage unavailable: no usage provider is registered")
        throw new WarehouseUsageUnavailableError("no usage provider is registered")
      }
      const parts = await Promise.all(
        providers.map(async (p) => {
          try {
            return await p.locationUsage(orgId, locationIds, tx)
          } catch (error) {
            logger.error({ err: error, provider: p.name, orgId }, "warehouse usage provider failed")
            throw new WarehouseUsageUnavailableError(
              `usage provider "${p.name}" failed: ${error instanceof Error ? error.message : String(error)}`
            )
          }
        })
      )
      return {
        withStock: uniq(parts.flatMap((p) => p.withStock)),
        withOpenDocuments: uniq(parts.flatMap((p) => p.withOpenDocuments)),
        withHistory: uniq(parts.flatMap((p) => p.withHistory)),
      }
    },
    async warehouseUsage(orgId, warehouseId, tx) {
      if (providers.length === 0) {
        logger.error({ orgId }, "warehouse usage unavailable: no usage provider is registered")
        throw new WarehouseUsageUnavailableError("no usage provider is registered")
      }
      const parts = await Promise.all(
        providers.map(async (p) => {
          try {
            return await p.warehouseUsage(orgId, warehouseId, tx)
          } catch (error) {
            logger.error({ err: error, provider: p.name, orgId }, "warehouse usage provider failed")
            throw new WarehouseUsageUnavailableError(
              `usage provider "${p.name}" failed: ${error instanceof Error ? error.message : String(error)}`
            )
          }
        })
      )
      return {
        hasStock: parts.some((p) => p.hasStock),
        hasOpenDocuments: parts.some((p) => p.hasOpenDocuments),
        isReferenced: parts.some((p) => p.isReferenced),
      }
    },
  }
}

/** The one shared registry. The API bootstrap registers the providers explicitly. */
export const warehouseUsageRegistry = createWarehouseUsageRegistry()
