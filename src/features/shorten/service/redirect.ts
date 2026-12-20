import { readCookie } from '../../../shared/cookies.ts'
import {
  clientIp,
  type LinkStore,
  matchIpRule,
  type ParsedLink,
  parseLinkValue,
  pickVariant,
  type RulesLink,
  type SplitLink,
  splitBuckets,
  VISITOR_COOKIE,
  visitorCookie,
} from '../../../shared/link/index.ts'
import { log, traceSpan } from '../../../shared/observability.ts'
import { isUrlSafe } from '../../../shared/safety.ts'
import type { Endpoints, WorkerSettings } from '../../../shared/types.ts'
import type { RoutingSwitchesLike } from './types.ts'

interface Resolution {
  destination: string | null
  setCookie: string | null
}

export interface RedirectDependencies {
  worker: WorkerSettings
  endpoints: Endpoints
  store: LinkStore
  routingSwitches: RoutingSwitchesLike
  notFound: () => Promise<Response> | Response
  fetchInterstitial: (
    url: string | null,
    destination: string,
  ) => Promise<Response>
}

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

async function isSwitchedOff(
  routingSwitches: RoutingSwitchesLike,
  kind: string,
  key: string,
): Promise<boolean> {
  if (await routingSwitches.isOn(kind)) return false
  log('info', 'redirect.switch_off', { key, kind })
  return true
}

async function resolveSplit(
  link: SplitLink,
  request: Request,
  key: string,
  routingSwitches: RoutingSwitchesLike,
): Promise<Resolution> {
  if (await isSwitchedOff(routingSwitches, 'ab', key)) {
    return { destination: link.fallback, setCookie: null }
  }
  const buckets = splitBuckets(link.variants, link.fallback)
  if (buckets.length === 0) return { destination: null, setCookie: null }
  const existingVisitor = readCookie(request, VISITOR_COOKIE)
  const visitorId = existingVisitor ?? crypto.randomUUID()
  return {
    destination: await pickVariant(buckets, key, visitorId),
    setCookie: existingVisitor ? null : visitorCookie(visitorId),
  }
}

async function resolveRules(
  link: RulesLink,
  request: Request,
  key: string,
  routingSwitches: RoutingSwitchesLike,
): Promise<Resolution> {
  if (await isSwitchedOff(routingSwitches, 'ip', key)) {
    return { destination: link.fallback, setCookie: null }
  }
  const destination = matchIpRule(link.rules, link.fallback, clientIp(request))
  return { destination, setCookie: null }
}

function resolveLink(
  link: ParsedLink,
  request: Request,
  key: string,
  routingSwitches: RoutingSwitchesLike,
): Promise<Resolution> {
  if (link.type === 'split') {
    return resolveSplit(link, request, key, routingSwitches)
  }
  if (link.type === 'rules') {
    return resolveRules(link, request, key, routingSwitches)
  }
  return Promise.resolve({ destination: link.url, setCookie: null })
}

export class RedirectService {
  readonly worker: WorkerSettings
  readonly endpoints: Endpoints
  readonly store: LinkStore
  readonly routingSwitches: RoutingSwitchesLike
  readonly notFound: () => Promise<Response> | Response
  readonly fetchInterstitial: (
    url: string | null,
    destination: string,
  ) => Promise<Response>

  constructor(dependencies: RedirectDependencies) {
    this.worker = dependencies.worker
    this.endpoints = dependencies.endpoints
    this.store = dependencies.store
    this.routingSwitches = dependencies.routingSwitches
    this.notFound = dependencies.notFound
    this.fetchInterstitial = dependencies.fetchInterstitial
  }

  handle(
    request: Request,
    path: string,
    params: string,
    suffix: string | null = null,
  ): Promise<Response> {
    return traceSpan('redirect', async (span) => {
      const key = suffix ? `${path}/${suffix}` : path
      if (span.isTraced) span.setAttribute('shortlink.key', key || '')

      const link = await this.activeLink(key)
      if (!link) return this.notFound()

      const { destination, setCookie } = await resolveLink(
        link,
        request,
        key,
        this.routingSwitches,
      )
      if (!destination) return this.notFound()
      const target = params ? destination + params : destination
      return this.redirectTo(target, key, link.type, setCookie)
    })
  }

  private async activeLink(key: string): Promise<ParsedLink | null> {
    if (!key) return null
    const value = await this.store.get(key)
    if (!value) {
      log('info', 'redirect.not_found', { key })
      return null
    }
    const link = parseLinkValue(value)
    if (!link.enabled) {
      log('info', 'redirect.disabled', { key })
      return null
    }
    return link
  }

  private async redirectTo(
    target: string,
    key: string,
    kind: ParsedLink['type'],
    setCookie: string | null,
  ): Promise<Response> {
    if (
      this.worker.safe_browsing_api_key &&
      !(await isUrlSafe(target, this.worker, this.endpoints))
    ) {
      log('warn', 'redirect.unsafe_url', { key })
      return this.fetchInterstitial(this.endpoints.safeBrowsingWarning, target)
    }
    if (this.worker.no_ref === 'on') {
      return this.fetchInterstitial(this.endpoints.noRefPage, target)
    }
    log('info', 'redirect.success', { key, kind })
    return redirectResponse(target, setCookie)
  }
}
