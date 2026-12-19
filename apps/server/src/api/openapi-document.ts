/**
 * The OpenAPI document as the exact bytes `/api/openapi.json` serves (#1641).
 *
 * The bytes are generated at build time by `scripts/generate-openapi.ts` and committed in
 * `openapi-document.generated.ts`, so no Worker ever builds the document. It used to be built in
 * the isolate: walking every registered route and turning the Zod schemas into JSON Schema cost
 * 444-1,093 ms of CPU on the real registry (530 paths, 2.5 MB of JSON at `dev` `4acd08ab`), against
 * a Workers Free limit of 10 ms per HTTP request. The route answered 503 with Cloudflare 1102 in
 * production on `v0.8.0` while `/api/health` stayed 200.
 *
 * Caching the built document in the isolate (the previous fix here) only helped a warm isolate: the
 * first request on a cold one still paid the build, was terminated for it, and so could never cache
 * anything. Serving a constant has no first-request cost at all, which is the case that fix could
 * not cover.
 *
 * What this does not change: the route is still public and unauthenticated, so a caller can still
 * ask for 2.5 MB as often as it likes. It costs the Worker no CPU to answer now, but whether the
 * route should be gated is a product decision, not this one.
 *
 * A route added without regenerating leaves these bytes stale; `openapi-document.spec.ts` fails on
 * the difference. Regenerate with `pnpm --filter @avuny/books-server openapi:generate`.
 *
 * The generated module is loaded on demand rather than imported at the top of this file: a static
 * import makes every isolate parse its 2.9 MB before the first request, including the isolates that
 * never serve this route. `loadOpenApiDocumentBody` keeps the bytes identical and moves that parse
 * onto the request that asks for them.
 */
export async function loadOpenApiDocumentBody(): Promise<string> {
  // Deferred on purpose (#1641 startup CPU): the generated module is 2.9 MB of source, and a static
  // import makes every isolate parse it before the first request, including isolates that never
  // serve `/api/openapi.json`. A dynamic import is evaluated on the request that needs it and then
  // cached by the module graph, so the bytes served are the same and the startup cost moves off the
  // cold path.
  const { OPENAPI_DOCUMENT_JSON } = await import(
    "./openapi-document.generated.js"
  )
  return OPENAPI_DOCUMENT_JSON
}
