import { fetchFrontendAsset } from '../features/assets/service/assets.ts'
import { isReadMethod } from '../shared/http.ts'
import type { WorkerEnv } from '../shared/types.ts'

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

export async function docsResponse(
  request: Request,
  requestURL: URL,
  env: WorkerEnv,
): Promise<Response | null> {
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
