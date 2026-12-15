import { fetchFrontendAsset } from '../features/assets/service/assets.ts'
import type { FlagRoutes } from '../features/flagship/handler/routes.ts'
import type { FlagshipAdapter } from '../features/flagship/service/index.ts'
import { handleLinksPage } from '../features/links/handler/index.ts'
import { handleLoginRequest } from '../features/pat-login/handler/index.ts'
import { handleFlagshipPage } from '../features/routing-switches/handler/page.ts'
import type { Shortener } from '../features/shorten/service/index.ts'
import {
  type AuthResult,
  handleAdminRequest,
  isAdminPath,
  LOGIN_PATH,
} from '../middleware/auth.ts'
import { flagshipPagePath, linksPagePath } from '../shared/paths.ts'
import type { WorkerEnv, WorkerSettings } from '../shared/types.ts'

export const API_DOC_PATHS: ReadonlySet<string> = new Set([
  '/api/',
  '/api/index.html',
  '/api/openapi.yaml',
])

export const ABOUT_DOC_PATHS: ReadonlySet<string> = new Set([
  '/about',
  '/about.html',
])

export interface RouteContext {
  request: Request
  requestURL: URL
  env: WorkerEnv
  shortener: Shortener
  flagRoutes: FlagRoutes
  homePath: string
  shortenPath: string
}

export interface EarlyContext extends RouteContext {
  authorize: (request: Request) => Promise<AuthResult>
  worker: WorkerSettings
  flagshipAdapter: FlagshipAdapter
}

export async function handleEarlyRequest(
  ctx: EarlyContext,
): Promise<Response | null> {
  const {
    request,
    requestURL,
    env,
    shortener,
    flagRoutes,
    authorize,
    homePath,
    shortenPath,
    flagshipAdapter,
  } = ctx
  if (request.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: shortener.htmlHeaders() })
  }

  if (isAdminPath(requestURL.pathname)) return handleAdminRequest(request, env)
  if (requestURL.pathname === LOGIN_PATH)
    return handleLoginRequest(request, env, homePath)
  const linksPage = linksPagePath(homePath)
  if (
    requestURL.pathname === linksPage ||
    requestURL.pathname.startsWith(`${linksPage}/`)
  ) {
    return handleLinksPage(request, env, { homePath, worker: ctx.worker })
  }
  const flagshipPage = flagshipPagePath(homePath)
  if (
    requestURL.pathname === flagshipPage ||
    requestURL.pathname.startsWith(`${flagshipPage}/`)
  ) {
    return handleFlagshipPage(request, env, {
      adapter: flagshipAdapter,
      homePath,
    })
  }
  if (request.method === 'POST') {
    const authorization = await authorize(request)
    if (!authorization.ok) {
      return shortener.jsonResponse(
        { status: authorization.status, message: authorization.message },
        authorization.status,
      )
    }
  }

  const settingsResponse = await flagRoutes.handleSettings(
    request,
    requestURL.pathname,
  )
  if (settingsResponse) return settingsResponse

  if (request.method === 'POST') {
    return shortener.handleShorten(request, requestURL, {
      apiPath: requestURL.pathname,
      allowedApiPaths: [shortenPath],
    })
  }

  if (request.method !== 'GET' && request.method !== 'HEAD') return null
  if (requestURL.pathname === '/api') {
    return Response.redirect(
      new URL(`/api/${requestURL.search}`, requestURL).href,
      308,
    )
  }
  if (requestURL.pathname === '/about/') {
    return Response.redirect(
      new URL(`/about${requestURL.search}`, requestURL).href,
      308,
    )
  }
  if (ABOUT_DOC_PATHS.has(requestURL.pathname)) {
    return fetchFrontendAsset(env, request, '/about')
  }
  if (API_DOC_PATHS.has(requestURL.pathname)) {
    return fetchFrontendAsset(env, request, requestURL.pathname)
  }
  return null
}
