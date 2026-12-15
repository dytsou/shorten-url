import { tracing } from 'cloudflare:workers'

export type LogLevel = 'debug' | 'info' | 'warn' | 'error'
export type LogFields = Record<string, unknown>

export interface SpanLike {
  readonly isTraced: boolean
  setAttribute(name: string, value: unknown): void
}

export interface FlagDecisionLike {
  flagKey?: unknown
  outcome?: unknown
  variant?: unknown
  country?: unknown
  version?: unknown
  fallbackReason?: unknown
  durationMs?: unknown
  destination?: unknown
  [key: string]: unknown
}

const FLAG_OUTCOMES = new Set(['matched', 'unmatched', 'unpublished', 'failed'])

function boundedString(value: unknown, maxLength: number): string | null {
  return typeof value === 'string' && value ? value.slice(0, maxLength) : null
}

export function log(
  level: LogLevel,
  event: string,
  fields: LogFields = {},
): void {
  console.log({ level, event, ts: new Date().toISOString(), ...fields })
}

export function logError(
  event: string,
  error: unknown,
  fields: LogFields = {},
): void {
  console.error({
    level: 'error',
    event,
    ts: new Date().toISOString(),
    error:
      error instanceof Error
        ? { message: error.message, name: error.name }
        : { message: String(error) },
    ...fields,
  })
}

export function requestFields(request: Request): LogFields {
  const url = new URL(request.url)
  return {
    http: {
      method: request.method,
      path: url.pathname,
      ...(url.search ? { query: url.search } : {}),
    },
    ...(request.cf?.colo || request.cf?.country
      ? {
          client: {
            ...(request.cf.colo ? { colo: request.cf.colo } : {}),
            ...(request.cf.country ? { country: request.cf.country } : {}),
          },
        }
      : {}),
  }
}

export function flagEvaluationFields(
  decision?: FlagDecisionLike | null,
): LogFields {
  const key = boundedString(decision?.flagKey, 64) || 'shorten-routing'
  const outcome =
    typeof decision?.outcome === 'string' && FLAG_OUTCOMES.has(decision.outcome)
      ? decision.outcome
      : 'failed'
  const variant = boundedString(decision?.variant, 64)
  const country =
    typeof decision?.country === 'string' &&
    /^[A-Za-z]{2}$/.test(decision.country)
      ? decision.country.toUpperCase()
      : null
  const version = boundedString(decision?.version, 128)
  const fallbackReason = boundedString(decision?.fallbackReason, 128)
  const durationMs = decision?.durationMs

  return {
    flagship: {
      key,
      outcome,
      ...(variant ? { variant } : {}),
      ...(country ? { country } : {}),
      ...(version ? { version } : {}),
      ...(fallbackReason ? { fallback_reason: fallbackReason } : {}),
    },
    duration_ms:
      typeof durationMs === 'number' && Number.isFinite(durationMs)
        ? Math.max(0, Math.round(durationMs))
        : null,
  }
}

function setRequestSpanAttributes(span: SpanLike, request: Request): void {
  if (!span.isTraced) return
  const url = new URL(request.url)
  span.setAttribute('http.request.method', request.method)
  span.setAttribute('url.path', url.pathname)
  if (request.cf?.colo) span.setAttribute('cf.colo', request.cf.colo)
  if (request.cf?.country) span.setAttribute('cf.country', request.cf.country)
}

export type FetchHandler<Env> = (
  request: Request,
  env: Env,
  ctx: ExecutionContext,
) => Promise<Response>

export interface ObservedFetch<Env> {
  fetch(request: Request, env: Env, ctx: ExecutionContext): Promise<Response>
}

export function withFetchObservability<Env>(
  handler: FetchHandler<Env>,
): ObservedFetch<Env> {
  async function observedFetch(
    request: Request,
    env: Env,
    ctx: ExecutionContext,
  ): Promise<Response> {
    return tracing.enterSpan('fetch', async (span: SpanLike) => {
      const fields = requestFields(request)
      setRequestSpanAttributes(span, request)
      log('info', 'request.start', fields)

      try {
        const response = await handler(request, env, ctx)
        const status = response.status
        if (span.isTraced)
          span.setAttribute('http.response.status_code', status)
        log('info', 'request.complete', {
          ...fields,
          http: { ...(fields.http as LogFields), status },
        })
        return response
      } catch (error) {
        logError('request.error', error, fields)
        throw error
      }
    })
  }

  return { fetch: observedFetch }
}

export function traceSpan<T>(
  name: string,
  fn: (span: SpanLike) => Promise<T>,
  attributes: Record<string, string | number | boolean | undefined> = {},
): Promise<T> {
  return tracing.enterSpan(name, async (span: SpanLike) => {
    if (span.isTraced) {
      for (const [key, value] of Object.entries(attributes)) {
        if (value !== undefined) span.setAttribute(key, value)
      }
    }
    return fn(span)
  })
}
