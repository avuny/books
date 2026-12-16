/**
 * The OpenAPI document is built once per isolate and the same bytes are served afterwards (#1641).
 *
 * Building it walks every registered route and turns the Zod schemas into JSON Schema. Measured at
 * `dev` `4acd08ab` on 16 Dec 2026 with `app.getOpenAPIDocument(...)` on the real registry: 530 paths,
 * 2,497,349 bytes of JSON, and 444-1,093 ms of CPU per build in Node after warm-up. That is far past
 * the per-request CPU budget, and on v0.8.0 the route answered 503 with Cloudflare 1102 (Worker CPU
 * time exceeded) while `/api/health` stayed 200.
 *
 * Caching the serialized string rather than the object matters: `JSON.stringify` of 2.4 MB is a
 * measurable share of the cost and there is no reason to pay it per request.
 *
 * What this does not fix, and should not be read as fixing: the first request on a cold isolate
 * still pays the build. If that first request is still over budget, the next step is to generate
 * the document at build time (`scripts/generate-openapi.ts`) and ship it rather than build it in the
 * Worker at all.
 */
export function createOpenApiDocumentBody(build: () => unknown): () => string {
  let cached: string | undefined
  return () => (cached ??= JSON.stringify(build()))
}
