import config from '../config/config.ts'
import { createWorkerHandler } from './lib/app/index.ts'
import {
  parseSpecialRedirectRules,
  redirectForSpecialRule,
  type SpecialRedirectRule,
} from './lib/features/special-redirect/service/rules.ts'
import {
  type ObservedFetch,
  withFetchObservability,
} from './lib/middleware/observability.ts'
import type { WorkerEnv } from './lib/shared/types.ts'

const appFetchHandler = createWorkerHandler({ configOverrides: config })
let cachedRulesValue: string | undefined
let cachedRules: SpecialRedirectRule[] = []

function rulesFromEnvironment(
  value: string | undefined,
): SpecialRedirectRule[] {
  if (value === cachedRulesValue) return cachedRules
  cachedRulesValue = value
  cachedRules = []
  if (typeof value !== 'string' || !value.trim()) return cachedRules

  try {
    cachedRules = parseSpecialRedirectRules(value)
  } catch (error) {
    console.error({
      level: 'error',
      event: 'special_redirect.invalid_config',
      message: error instanceof Error ? error.message : String(error),
    })
  }
  return cachedRules
}

export async function workerFetchHandler(
  request: Request,
  env: WorkerEnv,
): Promise<Response> {
  if (request.method === 'GET' || request.method === 'HEAD') {
    const redirect = redirectForSpecialRule(
      request,
      rulesFromEnvironment(env?.SPECIAL_REDIRECT_RULES),
    )
    if (redirect) return redirect
  }
  return appFetchHandler(request, env)
}

const observedWorker: ObservedFetch<WorkerEnv> =
  withFetchObservability<WorkerEnv>(workerFetchHandler)

export default observedWorker
