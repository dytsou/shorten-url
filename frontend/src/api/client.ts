import { workerUrl } from './config.ts'
import type {
  AdvancedInput,
  FetchLike,
  FetchResponseLike,
  FrontendConfig,
  ShortenInput,
  WorkerErrorBody,
} from './types.ts'

const RAW_BODY_PREVIEW_LENGTH = 240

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

function bodyMessage(record: WorkerErrorBody): string {
  const field =
    typeof record.message === 'string' ? record.message : record.error
  return typeof field === 'string' ? field.trim() : ''
}

export function errorMessage(
  body: unknown,
  status?: number,
  fallback = 'The request could not be completed',
): string {
  const message = bodyMessage((body ?? {}) as WorkerErrorBody)
  if (message) return message
  return status ? `${fallback} (${status})` : fallback
}

function parseRawBody(raw: string): unknown {
  if (!raw) return {}
  try {
    return JSON.parse(raw)
  } catch {
    return { message: raw.slice(0, RAW_BODY_PREVIEW_LENGTH) }
  }
}

export async function readResponseBody(
  response: FetchResponseLike,
): Promise<unknown> {
  if (typeof response.text === 'function') {
    return parseRawBody(await response.text())
  }
  if (typeof response.json === 'function') return response.json()
  return {}
}

function jsonRequestInit(method: string, body: unknown): RequestInit {
  const headers: Record<string, string> = { Accept: 'application/json' }
  if (body !== undefined) headers['Content-Type'] = 'application/json'
  return {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  }
}

export async function requestJson(
  url: string,
  {
    fetchImpl = globalThis.fetch as unknown as FetchLike,
    method = 'GET',
    body,
  }: { fetchImpl?: FetchLike; method?: string; body?: unknown } = {},
): Promise<unknown> {
  if (typeof fetchImpl !== 'function')
    throw new TypeError('Fetch is not available')

  const response = await fetchImpl(url, jsonRequestInit(method, body))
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

function advancedFields(advanced: AdvancedInput): Record<string, unknown> {
  if (advanced.mode === 'ip') {
    return {
      mode: 'ip',
      rules: advanced.rules.map((rule) => ({
        cidr: rule.cidr.trim(),
        url: rule.url.trim(),
        enabled: rule.enabled,
      })),
      fallback: advanced.fallback.trim(),
    }
  }
  return {
    mode: 'ab',
    variants: advanced.destinations.map((destination) => ({
      url: destination.url.trim(),
      weight: destination.weight.trim(),
      enabled: destination.enabled,
    })),
    fallback: advanced.fallback.trim(),
  }
}

function shortenPayload({
  url,
  customSlug,
  advanced,
}: ShortenInput): Record<string, unknown> {
  const slug = customSlug?.trim()
  const slugField = slug ? { custom_slug: slug } : {}
  if (advanced) return { ...advancedFields(advanced), ...slugField }
  return { url: url.trim(), ...slugField }
}

function shortUrlFrom(result: { short_url?: unknown } | null): string {
  if (typeof result?.short_url !== 'string' || !result.short_url) {
    throw new WorkerApiError(
      'The Worker returned an invalid short URL',
      502,
      result,
    )
  }
  return result.short_url
}

export async function shortenUrl(
  input: ShortenInput,
  config: Pick<FrontendConfig, 'workerOrigin' | 'shortenApiPath'>,
  fetchImpl: FetchLike = globalThis.fetch as unknown as FetchLike,
): Promise<string> {
  const result = (await requestJson(workerUrl(config.shortenApiPath, config), {
    fetchImpl,
    method: 'POST',
    body: shortenPayload(input),
  })) as { short_url?: unknown } | null
  return shortUrlFrom(result)
}
