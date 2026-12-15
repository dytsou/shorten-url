import { log } from '../../../shared/observability.ts'
import type { FlagshipBinding, WorkerEnv } from '../../../shared/types.ts'
import {
  FLAGSHIP_CONTEXT_ATTRIBUTES,
  fromProviderFlag,
  normalizeCountry,
  SHORTENING_FLAG_KEY,
} from '../domain/index.ts'
import { type FlagDecision, runtimeDecision } from './decision.ts'
import { createManagementApi } from './management.ts'
import type {
  EvaluateOptions,
  FlagshipAdapter,
  FlagshipAdapterOptions,
} from './types.ts'

export function getBinding(env: WorkerEnv): FlagshipBinding | null {
  const binding = env.FLAGS
  return binding && typeof binding.getObjectDetails === 'function'
    ? binding
    : null
}

export function createFlagshipAdapter(
  env: WorkerEnv = {},
  {
    fetchImpl = globalThis.fetch,
    now = () => Date.now(),
    evaluationTimeoutMs = 200,
  }: FlagshipAdapterOptions = {},
): FlagshipAdapter {
  async function evaluate(
    country: unknown,
    {
      targetingKey,
      context: requestContext,
      flagKey = SHORTENING_FLAG_KEY,
    }: EvaluateOptions = {},
  ): Promise<FlagDecision> {
    const started = now()
    const binding = getBinding(env)
    const normalizedCountry = normalizeCountry(country)
    if (!binding) {
      return runtimeDecision(null, country, now() - started)
    }
    let timeoutId: ReturnType<typeof setTimeout> | undefined
    try {
      const providedContext: Record<string, string> = {}
      for (const attribute of FLAGSHIP_CONTEXT_ATTRIBUTES) {
        if (attribute === 'country') continue
        const value = requestContext?.[attribute]
        if (typeof value === 'string' && value.trim()) {
          providedContext[attribute] = value.trim()
        }
      }
      const context: Record<string, string> = {
        ...(normalizedCountry ? { country: normalizedCountry } : {}),
        ...providedContext,
        ...(typeof targetingKey === 'string' && targetingKey
          ? { targetingKey }
          : {}),
      }
      const details = await Promise.race([
        binding.getObjectDetails(
          flagKey,
          { url: null },
          Object.keys(context).length ? context : undefined,
        ),
        new Promise<never>((_, reject) => {
          timeoutId = setTimeout(
            () => reject(new Error('Flagship evaluation timed out')),
            evaluationTimeoutMs,
          )
        }),
      ])
      return runtimeDecision(details, country, now() - started)
    } catch (error) {
      const message = error instanceof Error ? error.message : ''
      const fallbackReason = message.includes('timed out')
        ? 'timeout'
        : 'provider_error'
      log('warn', 'flagship.evaluate_failed', {
        fallback_reason: fallbackReason,
      })
      return {
        outcome: 'failed',
        country: normalizedCountry,
        fallbackReason,
        durationMs: now() - started,
      }
    } finally {
      clearTimeout(timeoutId)
    }
  }

  return {
    evaluate,
    ...createManagementApi(env, fetchImpl),
    normalizeProviderFlag: fromProviderFlag,
  }
}
