import {
  clientIp,
  matchIpRule,
  parseLinkValue,
  pickVariant,
  readCookie,
  splitBuckets,
  VISITOR_COOKIE,
  visitorCookie,
} from '../../../shared/link/index.ts'
import { log, traceSpan } from '../../../shared/observability.ts'
import { isUrlSafe } from '../../../shared/safety.ts'
import type { Endpoints, WorkerSettings } from '../../../shared/types.ts'
import type { RoutingSwitchesLike } from './types.ts'

export type RedirectHandler = (
  request: Request,
  path: string,
  params: string,
  suffix?: string | null,
) => Promise<Response>

function redirectResponse(
  destination: string,
  setCookie: string | null,
): Response {
  const headers: Record<string, string> = {
    Location: new URL(destination).href,
  }
  if (setCookie) headers['Set-Cookie'] = setCookie
  return new Response(null, { status: 302, headers })
}

export function createRedirectHandler({
  worker,
  endpoints,
  kv,
  routingSwitches,
  notFound,
  fetchInterstitial,
}: {
  worker: WorkerSettings
  endpoints: Endpoints
  kv: KVNamespace
  routingSwitches: RoutingSwitchesLike
  notFound: () => Promise<Response> | Response
  fetchInterstitial: (
    url: string | null,
    destination: string,
  ) => Promise<Response>
}): RedirectHandler {
  return function handleShortUrlRedirect(request, path, params, suffix = null) {
    return traceSpan('redirect', async (span) => {
      const key = suffix ? `${path}/${suffix}` : path
      if (span.isTraced) span.setAttribute('shortlink.key', key || '')

      if (!key) return notFound()

      const value = await kv.get(key)
      if (!value) {
        log('info', 'redirect.not_found', { key })
        return notFound()
      }

      const link = parseLinkValue(value)
      if (!link.enabled) {
        log('info', 'redirect.disabled', { key })
        return notFound()
      }
      let setCookie: string | null = null
      let destination: string | null
      if (link.type === 'split') {
        if (!(await routingSwitches.isOn('ab'))) {
          log('info', 'redirect.switch_off', { key, kind: 'ab' })
          destination = link.fallback
        } else {
          const buckets = splitBuckets(link.variants, link.fallback)
          if (buckets.length === 0) return notFound()
          const existingVisitor = readCookie(request, VISITOR_COOKIE)
          const visitorId = existingVisitor ?? crypto.randomUUID()
          if (!existingVisitor) setCookie = visitorCookie(visitorId)
          destination = await pickVariant(buckets, key, visitorId)
        }
      } else if (link.type === 'rules') {
        if (!(await routingSwitches.isOn('ip'))) {
          log('info', 'redirect.switch_off', { key, kind: 'ip' })
          destination = link.fallback
        } else {
          destination = matchIpRule(
            link.rules,
            link.fallback,
            clientIp(request),
          )
        }
      } else {
        destination = link.url
      }
      if (!destination) return notFound()
      const target = params ? destination + params : destination

      if (
        worker.safe_browsing_api_key &&
        !(await isUrlSafe(target, worker, endpoints))
      ) {
        log('warn', 'redirect.unsafe_url', { key })
        return fetchInterstitial(endpoints.safeBrowsingWarning, target)
      }
      if (worker.no_ref === 'on') {
        return fetchInterstitial(endpoints.noRefPage, target)
      }
      log('info', 'redirect.success', { key, kind: link.type })
      return redirectResponse(target, setCookie)
    })
  }
}
