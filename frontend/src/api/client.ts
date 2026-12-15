import { workerUrl } from './config.ts'
import type {
  FetchLike,
  FetchResponseLike,
  FrontendConfig,
  ShortenInput,
  WorkerErrorBody,
} from './types.ts'

export class WorkerApiError extends Error {
  readonly status: number
  readonly body: unknown

  constructor(message: string, status: number, body: unknown) {
    super(message)
    this.name = 'WorkerApiError'
    this.status = status
    this.body = body
  }
}

export function errorMessage(
  body: unknown,
  status?: number,
  fallback = 'The request could not be completed',
): string {
  const record = (body ?? {}) as WorkerErrorBody
  let message = ''
  if (typeof record.message === 'string') {
    message = record.message.trim()
  } else if (typeof record.error === 'string') {
    message = record.error.trim()
  }
  if (message) return message
  return status ? `${fallback} (${status})` : fallback
}

export async function readResponseBody(
  response: FetchResponseLike,
): Promise<unknown> {
  if (typeof response.text === 'function') {
    const raw = await response.text()
    if (!raw) return {}
    try {
      return JSON.parse(raw)
    } catch {
      return { message: raw.slice(0, 240) }
    }
  }
  if (typeof response.json === 'function') return response.json()
  return {}
}

export async function requestJson(
  url: string,
  {
    fetchImpl = globalThis.fetch as unknown as FetchLike,
    method = 'GET',
    body,
  }: { fetchImpl?: FetchLike; method?: string; body?: unknown } = {},
): Promise<unknown> {
  if (typeof fetchImpl !== 'function') throw new Error('Fetch is not available')

  const headers: Record<string, string> = { Accept: 'application/json' }
  if (body !== undefined) headers['Content-Type'] = 'application/json'

  const response = await fetchImpl(url, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  })
  const responseBody = await readResponseBody(response)
  if (!response.ok) {
    throw new WorkerApiError(
      errorMessage(responseBody, response.status),
      response.status,
      responseBody,
    )
  }
  return responseBody
}

export async function shortenUrl(
  { url, customSlug }: ShortenInput,
  config: Pick<FrontendConfig, 'workerOrigin' | 'shortenApiPath'>,
  fetchImpl: FetchLike = globalThis.fetch as unknown as FetchLike,
): Promise<string> {
  const payload: { url: string; custom_slug?: string } = { url: url.trim() }
  if (customSlug?.trim()) payload.custom_slug = customSlug.trim()

  const result = (await requestJson(workerUrl(config.shortenApiPath, config), {
    fetchImpl,
    method: 'POST',
    body: payload,
  })) as { short_url?: unknown } | null
  if (typeof result?.short_url !== 'string' || !result.short_url) {
    throw new WorkerApiError(
      'The Worker returned an invalid short URL',
      502,
      result,
    )
  }
  return result.short_url
}
