import type { FlagshipAdapter } from '../features/flagship/service/index.ts'
import { createRuntimeConfig } from '../shared/runtime-config.ts'
import type {
  ConfigOverrides,
  RuntimeConfig,
  WorkerEnv,
} from '../shared/types.ts'
import { createRouteContext } from './context.ts'
import { handleEarlyRequest } from './early.ts'
import { handlePageRequest } from './page.ts'

export type WorkerHandler = (
  request: Request,
  env?: WorkerEnv,
) => Promise<Response>

/**
 * Compose the shared Worker request handler.
 *
 * Entrypoints provide only configuration overrides; route behavior lives here.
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
    const ctx = createRouteContext({
      request,
      env,
      config: fixedConfig || createRuntimeConfig(env, configOverrides),
      flagshipAdapter,
    })
    const earlyResponse = await handleEarlyRequest(ctx)
    if (earlyResponse) return earlyResponse
    return handlePageRequest(ctx)
  }
}
