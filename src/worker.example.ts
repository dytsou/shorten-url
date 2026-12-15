/**
 * URL Shortener — Cloudflare Worker (template)
 *
 * Example Worker entrypoint. Production uses the tracked `src/worker.ts`.
 * Requires KV namespaces bound as `LINKS` and `TOKENS`, and the `PATTERN_SECRET` secret.
 *
 * Routes:
 *   OPTIONS *                -> CORS preflight
 *   POST    /shorten         -> create short URL (requires a PAT)
 *   POST    /                -> compatibility create-short-URL endpoint (requires a PAT)
 *   GET     /                -> serve the Worker-hosted tabbed frontend
 *   *       /settings/api/*  -> Flagship management API (requires a PAT)
 *   *       /admin/*          -> owner bootstrap and token management (@dytsou/pattern)
 *   GET     /<key>           -> redirect a stored short link
 */

import {
  type ObservedFetch,
  withFetchObservability,
} from './lib/observability.ts'
import type { WorkerEnv } from './lib/types.ts'
import {
  createWorkerHandler,
  type WorkerHandler,
} from './lib/worker-handler/index.ts'

export const exampleFetchHandler: WorkerHandler = createWorkerHandler()

const observedWorker: ObservedFetch<WorkerEnv> =
  withFetchObservability<WorkerEnv>(exampleFetchHandler)

export default observedWorker
