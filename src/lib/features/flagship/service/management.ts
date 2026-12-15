import type { WorkerEnv } from '../../../shared/types.ts'
import {
  SHORTENING_FLAG_KEY,
  toProviderFlag,
  validateFlagDefinition,
} from '../domain/index.ts'
import { FlagshipManagementError, FlagshipUnavailableError } from './errors.ts'
import type { FlagshipAdapter } from './types.ts'

export type ManagementApi = Omit<
  FlagshipAdapter,
  'evaluate' | 'normalizeProviderFlag'
>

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

export function createManagementApi(
  env: WorkerEnv,
  fetchImpl: typeof fetch,
): ManagementApi {
  async function managementRequest(
    path = '',
    options: RequestInit = {},
  ): Promise<unknown> {
    const { token, url } = providerBase(env)
    const controller = new AbortController()
    const timeout = setTimeout(() => controller.abort(), 2000)
    let response: Response
    try {
      response = await fetchImpl(`${url}${path}`, {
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

  async function listFlags(): Promise<unknown> {
    return managementRequest()
  }

  async function getFlag(key: string = SHORTENING_FLAG_KEY): Promise<unknown> {
    return managementRequest(`/${encodeURIComponent(key)}`)
  }

  async function saveFlag(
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
      const current = (await getFlag(flagKey)) as {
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
    return managementRequest(`/${encodeURIComponent(String(flagKey))}`, {
      method: 'PUT',
      body: JSON.stringify(providerFlag),
    })
  }

  async function createFlag(definition: unknown): Promise<unknown> {
    const validated = validateFlagDefinition(definition)
    if (!validated.ok)
      throw new FlagshipManagementError(validated.errors.join('; '), 400)
    return managementRequest('', {
      method: 'POST',
      body: JSON.stringify(toProviderFlag(validated.value)),
    })
  }

  async function publishFlag(
    definition: unknown,
    expectedUpdatedAt: string,
  ): Promise<unknown> {
    const validated = validateFlagDefinition({
      ...(definition as object),
      enabled: true,
    })
    if (!validated.ok)
      throw new FlagshipManagementError(validated.errors.join('; '), 400)
    return saveFlag(validated.value, { expectedUpdatedAt })
  }

  async function upsertProviderFlag(
    key: string,
    body: unknown,
  ): Promise<unknown> {
    try {
      return await managementRequest(`/${encodeURIComponent(key)}`, {
        method: 'PUT',
        body: JSON.stringify(body),
      })
    } catch (error) {
      if (!(error instanceof FlagshipManagementError) || error.status !== 404)
        throw error
      return managementRequest('', {
        method: 'POST',
        body: JSON.stringify(body),
      })
    }
  }

  return {
    listFlags,
    getFlag,
    saveFlag,
    createFlag,
    publishFlag,
    upsertProviderFlag,
  }
}
