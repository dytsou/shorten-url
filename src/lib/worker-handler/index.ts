import { APP_GRANT, type AuthResult, authorizeRequest } from '../auth.ts'
import { endpointsFromFrontend } from '../endpoints.ts'
import { createFlagRoutes } from '../flag-routes.ts'
import {
  createFlagshipAdapter,
  type FlagshipAdapter,
} from '../flagship/index.ts'
import { createRoutingSwitches } from '../routing-switches.ts'
import { createRuntimeConfig } from '../runtime-config.ts'
import { createShortener } from '../shortener/index.ts'
import type { ConfigOverrides, RuntimeConfig, WorkerEnv } from '../types.ts'
import { handleEarlyRequest } from './early.ts'
import { handlePageRequest } from './page.ts'

export type WorkerHandler = (
  request: Request,
  env?: WorkerEnv,
) => Promise<Response>

/**
 * Compose the shared Worker request handler.
 *
 * Entrypoints provide only configuration overrides; route behavior lives here
 * so the production and example Workers cannot silently diverge.
 */
export function createWorkerHandler({
  config: fixedConfig,
  configOverrides = {},
  flagshipAdapter,
}: {
  config?: RuntimeConfig
  configOverrides?: ConfigOverrides
  flagshipAdapter?: FlagshipAdapter
} = {}): WorkerHandler {
  return async function workerHandler(
    request: Request,
    env: WorkerEnv = {},
  ): Promise<Response> {
    const config: RuntimeConfig =
      fixedConfig || createRuntimeConfig(env, configOverrides)
    const requestURL = new URL(request.url)
    const endpoints = endpointsFromFrontend(config.frontend)
    const homePath = config.frontend.homePath || '/'
    const shortenPath = config.frontend.shortenPath || homePath
    const authorize = (authorizedRequest: Request): Promise<AuthResult> =>
      authorizeRequest(
        authorizedRequest,
        env,
        new URL(authorizedRequest.url).pathname === shortenPath
          ? APP_GRANT
          : undefined,
      )
    const shortener = createShortener({
      worker: {
        ...config.worker,
        safe_browsing_api_key:
          env.SAFE_BROWSING_API_KEY ?? config.worker.safe_browsing_api_key,
      },
      endpoints,
      kv: env.LINKS as KVNamespace,
      routingSwitches: createRoutingSwitches({ env }),
    })
    const flagRoutes = createFlagRoutes({
      prefix: '/settings',
      shorteningPath: homePath,
      shortener,
      adapter: flagshipAdapter || createFlagshipAdapter(env),
      authorize,
    })

    const earlyResponse = await handleEarlyRequest({
      shortenPath,
      request,
      requestURL,
      env,
      shortener,
      flagRoutes,
      authorize,
      homePath,
      worker: config.worker,
    })
    if (earlyResponse) return earlyResponse
    return handlePageRequest({
      shortenPath,
      request,
      requestURL,
      env,
      shortener,
      flagRoutes,
      homePath,
    })
  }
}
