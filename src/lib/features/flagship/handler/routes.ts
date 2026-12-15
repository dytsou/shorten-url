import { parseCookie, stringifySetCookie } from 'cookie'
import type { AuthResult } from '../../../middleware/auth.ts'
import { flagEvaluationFields, log } from '../../../shared/observability.ts'
import type { Responses } from '../../../shared/responses.ts'
import {
  type ContextAttribute,
  FLAGSHIP_CONTEXT_ATTRIBUTES,
} from '../domain/index.ts'
import type { FlagshipAdapter } from '../service/index.ts'
import { createFlagManagement } from './settings.ts'

const TARGETING_KEY_COOKIE = 'shorten-url-targeting-key'
const TARGETING_KEY_PATTERN = /^[A-Za-z0-9_-]{16,128}$/
const REQUEST_CONTEXT_ATTRIBUTES: ContextAttribute[] =
  FLAGSHIP_CONTEXT_ATTRIBUTES.filter(
    (attribute) =>
      !['country', 'utmSource', 'utmMedium', 'utmCampaign'].includes(attribute),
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

function normalizePrefix(prefix: string): string {
  return `/${String(prefix || '').replace(/^\/|\/$/g, '')}`
}

function isPathWithin(path: string, prefix: string): boolean {
  return path === prefix || path.startsWith(`${prefix}/`)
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
  const value = parseCookie(request.headers.get('Cookie') ?? '')[
    TARGETING_KEY_COOKIE
  ]
  return value && TARGETING_KEY_PATTERN.test(value) ? value : null
}

function boundedContextValue(value: unknown, maxLength = 128): string | null {
  if (typeof value !== 'string') return null
  const normalized = value.trim()
  return normalized && normalized.length <= maxLength ? normalized : null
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
    stringifySetCookie({
      name: TARGETING_KEY_COOKIE,
      value: targetingKey,
      maxAge: 31536000,
      path: '/',
      httpOnly: true,
      secure: true,
      sameSite: 'lax',
    }),
  )
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  })
}

export function createFlagRoutes({
  prefix,
  shorteningPath,
  shortener,
  adapter,
  authorize,
  createTargetingKey = () => crypto.randomUUID(),
}: {
  prefix: string
  shorteningPath: string
  shortener: Pick<Responses, 'jsonResponse'>
  adapter: FlagshipAdapter
  authorize: (request: Request) => Promise<AuthResult>
  createTargetingKey?: () => string
}): FlagRoutes {
  const settingsPrefix = normalizePrefix(prefix)
  const management = createFlagManagement({
    adapter,
    responses: shortener as Responses,
    authorize,
  })
  const apiPrefix = `${settingsPrefix}/api`

  function handleSettings(
    request: Request,
    path: string,
  ): Response | Promise<Response> | null {
    if (!isPathWithin(path, settingsPrefix)) return null
    if (!isPathWithin(path, apiPrefix)) {
      return shortener.jsonResponse(
        { status: 404, message: 'Settings route not found' },
        404,
      )
    }
    return management.handle(request, managementRoute(path, apiPrefix))
  }

  async function evaluateShortening(
    request: Request,
    path: string,
    fallbackResponse?: () => Promise<Response>,
  ): Promise<Response | null> {
    if (request.method !== 'GET') return null
    if (path !== shorteningPath) return null
    const country = request.cf?.country
    const existingTargetingKey = targetingKeyFromRequest(request)
    const targetingKey = existingTargetingKey || createTargetingKey()
    const context = contextFromRequest(request)
    const decision = await adapter.evaluate(country, {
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

  return { handleSettings, evaluateShortening }
}
