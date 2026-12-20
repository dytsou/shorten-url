import { type Context, Hono } from 'hono'
import { handleLinksPage } from '../features/links/handler/index.ts'
import { handleLoginRequest } from '../features/pat-login/handler/index.ts'
import { handleFlagshipPage } from '../features/routing-switches/handler/page.ts'
import { handleAdminRequest, LOGIN_PATH } from '../middleware/auth.ts'
import { flagshipPagePath, linksPagePath } from '../shared/paths.ts'
import type { WorkerEnv } from '../shared/types.ts'
import type { AppServices } from './container.ts'
import { docsResponse } from './docs.ts'
import { handlePageRequest } from './page.ts'

type AppEnv = { Bindings: WorkerEnv }

async function apiResponse(
  request: Request,
  requestURL: URL,
  services: AppServices,
): Promise<Response | null> {
  const isPost = request.method === 'POST'
  if (isPost) {
    const authorization = await services.authorize(request)
    if (!authorization.ok) {
      return services.shortener.jsonResponse(
        { status: authorization.status, message: authorization.message },
        authorization.status,
      )
    }
  }

  const settingsResponse = await services.flagRoutes.handleSettings(
    request,
    requestURL.pathname,
  )
  if (settingsResponse) return settingsResponse
  if (!isPost) return null

  return services.shortener.handleShorten(request, requestURL, {
    apiPath: requestURL.pathname,
    allowedApiPaths: [services.shortenPath],
  })
}

export function buildApp(services: AppServices): Hono<AppEnv> {
  const {
    homePath,
    shortenPath,
    worker,
    shortener,
    flagRoutes,
    flagshipAdapter,
  } = services
  const linksPage = linksPagePath(homePath)
  const flagshipPage = flagshipPagePath(homePath)
  const app = new Hono<AppEnv>()
  app.onError((error) => {
    throw error
  })

  const admin = (c: Context<AppEnv>): Response | Promise<Response> =>
    handleAdminRequest(c.req.raw, c.env)
  const links = (c: Context<AppEnv>): Promise<Response> =>
    handleLinksPage(c.req.raw, c.env, { homePath, worker })
  const flagship = (c: Context<AppEnv>): Promise<Response> =>
    handleFlagshipPage(c.req.raw, c.env, {
      adapter: flagshipAdapter,
      homePath,
    })

  app.options('*', () => {
    return new Response(null, { status: 204, headers: shortener.htmlHeaders() })
  })
  app.all('/admin', admin)
  app.all('/admin/*', admin)
  app.all(LOGIN_PATH, (c) => handleLoginRequest(c.req.raw, c.env, homePath))
  app.all(linksPage, links)
  app.all(`${linksPage}/*`, links)
  app.all(flagshipPage, flagship)
  app.all(`${flagshipPage}/*`, flagship)
  app.all('*', async (c, next) => {
    const response = await apiResponse(c.req.raw, new URL(c.req.url), services)
    return response ?? next()
  })
  app.all('*', async (c, next) => {
    const response = await docsResponse(c.req.raw, new URL(c.req.url), c.env)
    return response ?? next()
  })
  app.all('*', (c) =>
    handlePageRequest({
      request: c.req.raw,
      requestURL: new URL(c.req.url),
      env: c.env,
      shortener,
      flagRoutes,
      homePath,
      shortenPath,
    }),
  )
  return app
}
