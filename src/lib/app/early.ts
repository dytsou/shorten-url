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
import { isReadMethod } from '../shared/http.ts'
import {
  flagshipPagePath,
  isPathWithin,
  linksPagePath,
} from '../shared/paths.ts'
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

const DOC_REDIRECTS: ReadonlyMap<string, string> = new Map([
  ['/api', '/api/'],
  ['/about/', '/about'],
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
  const { request, requestURL, env, shortener, homePath } = ctx
  if (request.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: shortener.htmlHeaders() })
  }
  if (isAdminPath(requestURL.pathname)) return handleAdminRequest(request, env)
  if (requestURL.pathname === LOGIN_PATH) {
    return handleLoginRequest(request, env, homePath)
  }

  const pageResponse = await handleManagementPage(ctx)
  if (pageResponse) return pageResponse
  const apiResponse = await handleApiRequest(ctx)
  if (apiResponse) return apiResponse
  return handleDocsRequest(ctx)
}

async function handleManagementPage(
  ctx: EarlyContext,
): Promise<Response | null> {
  const { request, requestURL, env, homePath, flagshipAdapter, worker } = ctx
  const { pathname } = requestURL
  if (isPathWithin(pathname, linksPagePath(homePath))) {
    return handleLinksPage(request, env, { homePath, worker })
  }
  if (isPathWithin(pathname, flagshipPagePath(homePath))) {
    return handleFlagshipPage(request, env, {
      adapter: flagshipAdapter,
      homePath,
    })
  }
  return null
}

async function handleApiRequest(ctx: EarlyContext): Promise<Response | null> {
  const { request, requestURL, shortener, flagRoutes, authorize, shortenPath } =
    ctx
  const isPost = request.method === 'POST'
  if (isPost) {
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
  if (!isPost) return null

  return shortener.handleShorten(request, requestURL, {
    apiPath: requestURL.pathname,
    allowedApiPaths: [shortenPath],
  })
}

async function handleDocsRequest(ctx: EarlyContext): Promise<Response | null> {
  const { request, requestURL, env } = ctx
  if (!isReadMethod(request.method)) return null

  const { pathname, search } = requestURL
  const redirectTarget = DOC_REDIRECTS.get(pathname)
  if (redirectTarget) {
    const location = new URL(`${redirectTarget}${search}`, requestURL).href
    return Response.redirect(location, 308)
  }
  if (ABOUT_DOC_PATHS.has(pathname)) {
    return fetchFrontendAsset(env, request, '/about')
  }
  if (API_DOC_PATHS.has(pathname)) {
    return fetchFrontendAsset(env, request, pathname)
  }
  return null
}
