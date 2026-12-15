import {
  fetchFrontendAsset,
  isFrontendAssetPath,
} from '../features/assets/service/assets.ts'
import { APP_GRANT, authorizeRequest, LOGIN_PATH } from '../middleware/auth.ts'
import type { RouteContext } from './early.ts'

export async function handlePageRequest(ctx: RouteContext): Promise<Response> {
  const {
    request,
    requestURL,
    env,
    shortener,
    flagRoutes,
    homePath,
    shortenPath,
  } = ctx
  const reservedPaths = [homePath, shortenPath].filter(
    (path, index, all) => path !== '/' && all.indexOf(path) === index,
  )
  if (
    requestURL.pathname === homePath &&
    (request.method === 'GET' || request.method === 'HEAD')
  ) {
    const authorization = await authorizeRequest(request, env, APP_GRANT)
    if (!authorization.ok) {
      const login = `${LOGIN_PATH}?next=${encodeURIComponent(homePath)}`
      return Response.redirect(new URL(login, requestURL).href, 302)
    }
  }
  const path = requestURL.pathname.split('/')[1] || ''
  const variantResponse = await flagRoutes.evaluateShortening(
    request,
    requestURL.pathname,
    () => fetchFrontendAsset(env, request, '/'),
  )
  if (variantResponse) return variantResponse
  if (requestURL.pathname === homePath)
    return fetchFrontendAsset(env, request, '/')
  if (requestURL.pathname === '/' && homePath !== '/') {
    return fetchFrontendAsset(env, request, '/docs/index.html')
  }
  if (requestURL.pathname === '/favicon.ico') {
    return Response.redirect(new URL('/favicon.svg', request.url).href, 302)
  }
  if (isFrontendAssetPath(requestURL.pathname)) {
    return fetchFrontendAsset(env, request, requestURL.pathname)
  }
  if (
    requestURL.pathname === '/api' ||
    requestURL.pathname.startsWith('/api/') ||
    reservedPaths.some(
      (reserved) =>
        requestURL.pathname === reserved ||
        requestURL.pathname.startsWith(`${reserved}/`),
    )
  ) {
    return shortener.jsonResponse(
      { status: 404, message: 'API route not found' },
      404,
    )
  }
  return shortener.handleShortUrlRedirect(request, path, requestURL.search)
}
