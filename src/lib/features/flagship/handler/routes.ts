import type { AuthResult } from '../../../middleware/auth.ts'
import { persistentCookie, readCookie } from '../../../shared/cookies.ts'
import { flagEvaluationFields, log } from '../../../shared/observability.ts'
import { isPathWithin } from '../../../shared/paths.ts'
import type { Responses } from '../../../shared/responses.ts'
import {
  type ContextAttribute,
  FLAGSHIP_CONTEXT_ATTRIBUTES,
} from '../domain/index.ts'
import type { FlagshipAdapter } from '../service/index.ts'
import { createFlagManagement, type FlagManagement } from './settings.ts'

const TARGETING_KEY_COOKIE = 'shorten-url-targeting-key'
const TARGETING_KEY_PATTERN = /^[\w-]{16,128}$/
const EXCLUDED_CONTEXT_ATTRIBUTES: ReadonlySet<string> = new Set([
  'country',
  'utmSource',
  'utmMedium',
  'utmCampaign',
])
const REQUEST_CONTEXT_ATTRIBUTES: ContextAttribute[] =
  FLAGSHIP_CONTEXT_ATTRIBUTES.filter(
    (attribute) => !EXCLUDED_CONTEXT_ATTRIBUTES.has(attribute),
  )
const CAMPAIGN_PARAMETERS: ReadonlyArray<readonly [string, ContextAttribute]> =
  [
    ['utm_source', 'utmSource'],
    ['utm_medium', 'utmMedium'],
    ['utm_campaign', 'utmCampaign'],
  ]

export interface FlagRoutes {
  handleSettings(
    request: Request,
    path: string,
  ): Response | Promise<Response> | null
  evaluateShortening(
    request: Request,
    path: string,
    fallbackResponse?: () => Promise<Response>,
  ): Promise<Response | null>
}

export interface FlagRoutesDependencies {
  prefix: string
  shorteningPath: string
  shortener: Pick<Responses, 'jsonResponse'>
  adapter: FlagshipAdapter
  authorize: (request: Request) => Promise<AuthResult>
  createTargetingKey?: () => string
}

function normalizePrefix(prefix: string): string {
  return `/${String(prefix || '').replace(/^\/|\/$/g, '')}`
}

function managementRoute(path: string, apiPrefix: string): string {
  const suffix = path === apiPrefix ? '' : path.slice(`${apiPrefix}/`.length)
  const routes: Record<string, string> = {
    flags: 'flags',
    flag: 'flag',
    'flag/shorten-routing': 'flag:shorten-routing',
    'flag/shorten-routing/publish': 'publish:shorten-routing',
  }
  return routes[suffix] || 'unknown'
}

function targetingKeyFromRequest(request: Request): string | null {
  const value = readCookie(request, TARGETING_KEY_COOKIE)
  return value && TARGETING_KEY_PATTERN.test(value) ? value : null
}

function boundedContextValue(value: unknown, maxLength = 128): string | null {
  if (typeof value !== 'string') return null
  const normalized = value.trim()
  return normalized.length > 0 && normalized.length <= maxLength
    ? normalized
    : null
}

function contextFromRequest(request: Request): Record<string, string> {
  const context: Record<string, string> = {}
  const geo = request.cf as unknown as Record<string, unknown> | undefined
  for (const attribute of REQUEST_CONTEXT_ATTRIBUTES) {
    const value = boundedContextValue(
      geo?.[attribute],
      attribute === 'timezone' ? 64 : 128,
    )
    if (value) context[attribute] = value
  }

  const language = boundedContextValue(
    request.headers
      .get('Accept-Language')
      ?.split(',', 1)[0]
      ?.split(';', 1)[0]
      ?.toLowerCase(),
    35,
  )
  if (language) context.language = language

  const url = new URL(request.url)
  for (const [parameter, attribute] of CAMPAIGN_PARAMETERS) {
    const value = boundedContextValue(url.searchParams.get(parameter))
    if (value) context[attribute] = value
  }
  return context
}

function setTargetingKeyCookie(
  response: Response,
  targetingKey: string,
): Response {
  const headers = new Headers(response.headers)
  headers.append(
    'Set-Cookie',
    persistentCookie(TARGETING_KEY_COOKIE, targetingKey),
  )
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  })
}

export class FlagRoutesService implements FlagRoutes {
  readonly settingsPrefix: string
  readonly apiPrefix: string
  readonly shorteningPath: string
  readonly shortener: Pick<Responses, 'jsonResponse'>
  readonly adapter: FlagshipAdapter
  readonly management: FlagManagement
  readonly createTargetingKey: () => string

  constructor(
    dependencies: FlagRoutesDependencies,
    management: FlagManagement,
  ) {
    this.settingsPrefix = normalizePrefix(dependencies.prefix)
    this.apiPrefix = `${this.settingsPrefix}/api`
    this.shorteningPath = dependencies.shorteningPath
    this.shortener = dependencies.shortener
    this.adapter = dependencies.adapter
    this.management = management
    this.createTargetingKey =
      dependencies.createTargetingKey ?? (() => crypto.randomUUID())
  }

  handleSettings(
    request: Request,
    path: string,
  ): Response | Promise<Response> | null {
    if (!isPathWithin(path, this.settingsPrefix)) return null
    if (!isPathWithin(path, this.apiPrefix)) {
      return this.shortener.jsonResponse(
        { status: 404, message: 'Settings route not found' },
        404,
      )
    }
    return this.management.handle(
      request,
      managementRoute(path, this.apiPrefix),
    )
  }

  async evaluateShortening(
    request: Request,
    path: string,
    fallbackResponse?: () => Promise<Response>,
  ): Promise<Response | null> {
    if (request.method !== 'GET') return null
    if (path !== this.shorteningPath) return null
    const country = request.cf?.country
    const existingTargetingKey = targetingKeyFromRequest(request)
    const targetingKey = existingTargetingKey || this.createTargetingKey()
    const context = contextFromRequest(request)
    const decision = await this.adapter.evaluate(country, {
      targetingKey,
      ...(Object.keys(context).length ? { context } : {}),
    })
    log('info', 'flagship.evaluation', flagEvaluationFields({ ...decision }))
    let response: Response | null = null
    if (decision.outcome === 'matched' && decision.destination) {
      response = Response.redirect(decision.destination, 302)
    } else if (fallbackResponse) {
      response = await fallbackResponse()
    }
    if (!response || existingTargetingKey) return response
    return setTargetingKeyCookie(response, targetingKey)
  }
}

export function createFlagRoutes(
  dependencies: FlagRoutesDependencies,
): FlagRoutes {
  const management = createFlagManagement({
    adapter: dependencies.adapter,
    responses: dependencies.shortener as Responses,
    authorize: dependencies.authorize,
  })
  return new FlagRoutesService(dependencies, management)
}
