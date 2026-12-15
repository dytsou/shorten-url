import {
  createFlagRoutes,
  type FlagRoutes,
} from '../features/flagship/handler/routes.ts'
import {
  createFlagshipAdapter,
  type FlagshipAdapter,
} from '../features/flagship/service/index.ts'
import { createRoutingSwitches } from '../features/routing-switches/service/switches.ts'
import {
  createShortener,
  type Shortener,
} from '../features/shorten/service/index.ts'
import {
  APP_GRANT,
  type AuthResult,
  authorizeRequest,
} from '../middleware/auth.ts'
import { endpointsFromFrontend } from '../shared/endpoints.ts'
import type {
  RuntimeConfig,
  WorkerEnv,
  WorkerSettings,
} from '../shared/types.ts'

export interface AppServices {
  homePath: string
  shortenPath: string
  worker: WorkerSettings
  shortener: Shortener
  flagRoutes: FlagRoutes
  flagshipAdapter: FlagshipAdapter
  authorize: (request: Request) => Promise<AuthResult>
}

function createAuthorizer(
  env: WorkerEnv,
  shortenPath: string,
): (request: Request) => Promise<AuthResult> {
  return (request) =>
    authorizeRequest(
      request,
      env,
      new URL(request.url).pathname === shortenPath ? APP_GRANT : undefined,
    )
}

function createAppShortener(env: WorkerEnv, config: RuntimeConfig): Shortener {
  return createShortener({
    worker: {
      ...config.worker,
      safe_browsing_api_key:
        env.SAFE_BROWSING_API_KEY ?? config.worker.safe_browsing_api_key,
    },
    endpoints: endpointsFromFrontend(config.frontend),
    kv: env.LINKS as KVNamespace,
    routingSwitches: createRoutingSwitches({ env }),
  })
}

export function createAppServices({
  env,
  config,
  flagshipAdapter,
}: {
  env: WorkerEnv
  config: RuntimeConfig
  flagshipAdapter?: FlagshipAdapter
}): AppServices {
  const homePath = config.frontend.homePath || '/'
  const shortenPath = config.frontend.shortenPath || homePath
  const authorize = createAuthorizer(env, shortenPath)
  const shortener = createAppShortener(env, config)
  const adapter = flagshipAdapter || createFlagshipAdapter(env)
  const flagRoutes = createFlagRoutes({
    prefix: '/settings',
    shorteningPath: homePath,
    shortener,
    adapter,
    authorize,
  })
  return {
    homePath,
    shortenPath,
    worker: config.worker,
    shortener,
    flagRoutes,
    flagshipAdapter: adapter,
    authorize,
  }
}
