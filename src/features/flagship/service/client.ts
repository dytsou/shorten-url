import { log } from '../../../shared/observability.ts'
import type { FlagshipBinding, WorkerEnv } from '../../../shared/types.ts'
import {
  FLAGSHIP_CONTEXT_ATTRIBUTES,
  type FlagDefinition,
  fromProviderFlag,
  normalizeCountry,
  SHORTENING_FLAG_KEY,
  toProviderFlag,
  validateFlagDefinition,
} from '../domain/index.ts'
import { type FlagDecision, runtimeDecision } from './decision.ts'
import { FlagshipManagementError, FlagshipUnavailableError } from './errors.ts'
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

export function providerBase(env: WorkerEnv): { token: string; url: string } {
  const accountId = env.CLOUDFLARE_ACCOUNT_ID
  const appId = env.FLAGSHIP_APP_ID
  const token = env.FLAGSHIP_API_TOKEN
  if (!accountId || !appId || !token) throw new FlagshipUnavailableError()
  return {
    token,
    url:
      env.FLAGSHIP_API_BASE_URL ||
      `https://api.cloudflare.com/client/v4/accounts/${encodeURIComponent(accountId)}/flagship/apps/${encodeURIComponent(appId)}/flags`,
  }
}

function providedContextFrom(
  requestContext: Record<string, unknown> | undefined,
): Record<string, string> {
  const providedContext: Record<string, string> = {}
  for (const attribute of FLAGSHIP_CONTEXT_ATTRIBUTES) {
    if (attribute === 'country') continue
    const value = requestContext?.[attribute]
    if (typeof value === 'string' && value.trim()) {
      providedContext[attribute] = value.trim()
    }
  }
  return providedContext
}

function fallbackReasonFor(error: unknown): 'timeout' | 'provider_error' {
  const message = error instanceof Error ? error.message : ''
  return message.includes('timed out') ? 'timeout' : 'provider_error'
}

export class FlagshipClient implements FlagshipAdapter {
  readonly env: WorkerEnv
  readonly fetchImpl: typeof fetch
  readonly now: () => number
  readonly evaluationTimeoutMs: number

  constructor(
    env: WorkerEnv = {},
    {
      fetchImpl = globalThis.fetch,
      now = () => Date.now(),
      evaluationTimeoutMs = 200,
    }: FlagshipAdapterOptions = {},
  ) {
    this.env = env
    this.fetchImpl = fetchImpl
    this.now = now
    this.evaluationTimeoutMs = evaluationTimeoutMs
  }

  async evaluate(
    country: unknown,
    {
      targetingKey,
      context: requestContext,
      flagKey = SHORTENING_FLAG_KEY,
    }: EvaluateOptions = {},
  ): Promise<FlagDecision> {
    const started = this.now()
    const binding = getBinding(this.env)
    const normalizedCountry = normalizeCountry(country)
    if (!binding) {
      return runtimeDecision(null, country, this.now() - started)
    }
    let timeoutId: ReturnType<typeof setTimeout> | undefined
    try {
      const providedContext = providedContextFrom(requestContext)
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
            this.evaluationTimeoutMs,
          )
        }),
      ])
      return runtimeDecision(details, country, this.now() - started)
    } catch (error) {
      const fallbackReason = fallbackReasonFor(error)
      log('warn', 'flagship.evaluate_failed', {
        fallback_reason: fallbackReason,
      })
      return {
        outcome: 'failed',
        country: normalizedCountry,
        fallbackReason,
        durationMs: this.now() - started,
      }
    } finally {
      clearTimeout(timeoutId)
    }
  }

  normalizeProviderFlag(flag: unknown): FlagDefinition | null {
    return fromProviderFlag(flag)
  }

  listFlags(): Promise<unknown> {
    return this.managementRequest()
  }

  getFlag(key: string = SHORTENING_FLAG_KEY): Promise<unknown> {
    return this.managementRequest(`/${encodeURIComponent(key)}`)
  }

  async saveFlag(
    definition: unknown,
    {
      key,
      expectedUpdatedAt,
    }: { key?: string; expectedUpdatedAt?: string } = {},
  ): Promise<unknown> {
    const flagKey =
      key ?? (definition as { key?: string } | null | undefined)?.key
    const validated = validateFlagDefinition(definition)
    if (!validated.ok) {
      throw new FlagshipManagementError(validated.errors.join('; '), 400)
    }
    if (expectedUpdatedAt !== undefined) {
      const current = (await this.getFlag(flagKey)) as {
        updated_at?: unknown
      } | null
      if (current?.updated_at !== expectedUpdatedAt) {
        throw new FlagshipManagementError(
          'Flag definition changed; reload before saving',
          409,
        )
      }
    }
    const providerFlag = toProviderFlag(validated.value)
    return this.managementRequest(`/${encodeURIComponent(String(flagKey))}`, {
      method: 'PUT',
      body: JSON.stringify(providerFlag),
    })
  }

  async createFlag(definition: unknown): Promise<unknown> {
    const validated = validateFlagDefinition(definition)
    if (!validated.ok)
      throw new FlagshipManagementError(validated.errors.join('; '), 400)
    return this.managementRequest('', {
      method: 'POST',
      body: JSON.stringify(toProviderFlag(validated.value)),
    })
  }

  async publishFlag(
    definition: unknown,
    expectedUpdatedAt: string,
  ): Promise<unknown> {
    const validated = validateFlagDefinition({
      ...(definition as object),
      enabled: true,
    })
    if (!validated.ok)
      throw new FlagshipManagementError(validated.errors.join('; '), 400)
    return this.saveFlag(validated.value, { expectedUpdatedAt })
  }

  async upsertProviderFlag(key: string, body: unknown): Promise<unknown> {
    try {
      return await this.managementRequest(`/${encodeURIComponent(key)}`, {
        method: 'PUT',
        body: JSON.stringify(body),
      })
    } catch (error) {
      if (!(error instanceof FlagshipManagementError) || error.status !== 404)
        throw error
      return this.managementRequest('', {
        method: 'POST',
        body: JSON.stringify(body),
      })
    }
  }

  private async managementRequest(
    path = '',
    options: RequestInit = {},
  ): Promise<unknown> {
    const { token, url } = providerBase(this.env)
    const fetcher = this.fetchImpl
    const controller = new AbortController()
    const timeout = setTimeout(() => controller.abort(), 2000)
    let response: Response
    try {
      response = await fetcher(`${url}${path}`, {
        ...options,
        signal: controller.signal,
        headers: {
          accept: 'application/json',
          'content-type': 'application/json',
          authorization: `Bearer ${token}`,
          ...(options.headers as Record<string, string> | undefined),
        },
      })
    } catch {
      throw new FlagshipManagementError(
        'Flagship management request failed',
        502,
      )
    } finally {
      clearTimeout(timeout)
    }
    let body: { success?: unknown; result?: unknown } | null = null
    try {
      body = (await response.json()) as { success?: unknown; result?: unknown }
    } catch {
      // Treat a non-JSON provider response as an unavailable provider.
    }
    if (!response.ok || !body?.success) {
      throw new FlagshipManagementError(
        'Flagship management request failed',
        response.status || 502,
      )
    }
    return body.result
  }
}

export function createFlagshipAdapter(
  env: WorkerEnv = {},
  options: FlagshipAdapterOptions = {},
): FlagshipAdapter {
  return new FlagshipClient(env, options)
}
