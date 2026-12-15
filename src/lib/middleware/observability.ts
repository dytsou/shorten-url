import { tracing } from 'cloudflare:workers'
import {
  type LogFields,
  log,
  logError,
  requestFields,
  type SpanLike,
} from '../shared/observability.ts'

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
