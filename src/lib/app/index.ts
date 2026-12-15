import type { FlagshipAdapter } from '../features/flagship/service/index.ts'
import { createRuntimeConfig } from '../shared/runtime-config.ts'
import type {
  ConfigOverrides,
  RuntimeConfig,
  WorkerEnv,
} from '../shared/types.ts'
import { createAppServices } from './container.ts'
import { buildApp } from './routes.ts'

export type WorkerHandler = (
  request: Request,
  env?: WorkerEnv,
) => Promise<Response>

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
    const config = fixedConfig || createRuntimeConfig(env, configOverrides)
    const services = createAppServices({ env, config, flagshipAdapter })
    return buildApp(services).fetch(request, env)
  }
}
