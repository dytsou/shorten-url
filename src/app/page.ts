import {
  fetchFrontendAsset,
  isFrontendAssetPath,
} from '../features/assets/service/assets.ts'
import type { FlagRoutes } from '../features/flagship/handler/routes.ts'
import type { Shortener } from '../features/shorten/service/index.ts'
import { APP_GRANT, authorizeRequest, LOGIN_PATH } from '../middleware/auth.ts'
import { isReadMethod } from '../shared/http.ts'
import { isPathWithin } from '../shared/paths.ts'
import type { WorkerEnv } from '../shared/types.ts'

export interface PageRouteContext {
  request: Request
  requestURL: URL
  env: WorkerEnv
  shortener: Shortener
  flagRoutes: FlagRoutes
  homePath: string
  shortenPath: string
}

function reservedPaths(homePath: string, shortenPath: string): string[] {
  return [homePath, shortenPath].filter(
    (path, index, all) => path !== '/' && all.indexOf(path) === index,
  )
}

function isApiPath(pathname: string, reserved: readonly string[]): boolean {
  return (
    isPathWithin(pathname, '/api') ||
    reserved.some((path) => isPathWithin(pathname, path))
  )
}

async function loginRedirectForHome(
  ctx: PageRouteContext,
): Promise<Response | null> {
  const { request, requestURL, env, homePath } = ctx
  if (requestURL.pathname !== homePath || !isReadMethod(request.method)) {
    return null
  }
  const authorization = await authorizeRequest(request, env, APP_GRANT)
  if (authorization.ok) return null
  const login = `${LOGIN_PATH}?next=${encodeURIComponent(homePath)}`
  return Response.redirect(new URL(login, requestURL).href, 302)
}

async function handleStaticRoute(
  ctx: PageRouteContext,
): Promise<Response | null> {
  const { request, requestURL, env, homePath } = ctx
  const { pathname } = requestURL
  switch (pathname) {
    case homePath:
      return fetchFrontendAsset(env, request, '/')
    case '/':
      return fetchFrontendAsset(env, request, '/docs/index.html')
    case '/favicon.ico':
      return Response.redirect(new URL('/favicon.svg', request.url).href, 302)
    default:
      return isFrontendAssetPath(pathname)
        ? fetchFrontendAsset(env, request, pathname)
        : null
  }
}

export async function handlePageRequest(
  ctx: PageRouteContext,
): Promise<Response> {
  const {
    request,
    requestURL,
    env,
    shortener,
    flagRoutes,
    homePath,
    shortenPath,
  } = ctx
  const loginRedirect = await loginRedirectForHome(ctx)
  if (loginRedirect) return loginRedirect
  const variantResponse = await flagRoutes.evaluateShortening(
    request,
    requestURL.pathname,
    () => fetchFrontendAsset(env, request, '/'),
  )
  if (variantResponse) return variantResponse
  const staticResponse = await handleStaticRoute(ctx)
  if (staticResponse) return staticResponse
  if (isApiPath(requestURL.pathname, reservedPaths(homePath, shortenPath))) {
    return shortener.jsonResponse(
      { status: 404, message: 'API route not found' },
      404,
    )
  }
  const path = requestURL.pathname.split('/')[1] || ''
  return shortener.handleShortUrlRedirect(request, path, requestURL.search)
}
