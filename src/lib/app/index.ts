import { createFlagRoutes } from '../features/flagship/handler/routes.ts'
import {
  createFlagshipAdapter,
  type FlagshipAdapter,
} from '../features/flagship/service/index.ts'
import { createRoutingSwitches } from '../features/routing-switches/service/switches.ts'
import { createShortener } from '../features/shorten/service/index.ts'
import {
  APP_GRANT,
  type AuthResult,
  authorizeRequest,
} from '../middleware/auth.ts'
import { endpointsFromFrontend } from '../shared/endpoints.ts'
import { createRuntimeConfig } from '../shared/runtime-config.ts'
import type {
  ConfigOverrides,
  RuntimeConfig,
  WorkerEnv,
} from '../shared/types.ts'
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
