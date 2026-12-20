import { KvLinkStore } from '../../../shared/link/index.ts'
import { log, logError, traceSpan } from '../../../shared/observability.ts'
import { createResponses, type Responses } from '../../../shared/responses.ts'
import type { Endpoints, WorkerSettings } from '../../../shared/types.ts'
import { PayloadValidator } from './payload.ts'
import { RedirectService } from './redirect.ts'
import { LinkRepository, type SaveResult } from './repository.ts'
import type {
  PayloadResult,
  RoutingSwitchesLike,
  ShortenBody,
  Shortener,
  ShortenOptions,
} from './types.ts'

export type {
  PayloadResult,
  RoutingSwitchesLike,
  ShortenBody,
  Shortener,
  ShortenOptions,
} from './types.ts'

export interface ShortenServiceDependencies {
  responses: Responses
  links: LinkRepository
  payloads: PayloadValidator
  redirects: RedirectService
}

export class ShortenService {
  readonly responses: Responses
  readonly links: LinkRepository
  readonly payloads: PayloadValidator
  readonly redirects: RedirectService

  constructor(dependencies: ShortenServiceDependencies) {
    this.responses = dependencies.responses
    this.links = dependencies.links
    this.payloads = dependencies.payloads
    this.redirects = dependencies.redirects
  }

  handleShortUrlRedirect(
    request: Request,
    path: string,
    params: string,
    suffix: string | null = null,
  ): Promise<Response> {
    return this.redirects.handle(request, path, params, suffix)
  }

  handleShorten(
    request: Request,
    requestURL: URL,
    { apiPath = '/', allowedApiPaths = ['/'] }: ShortenOptions = {},
  ): Promise<Response> {
    return traceSpan('shorten', async (span) => {
      if (span.isTraced) span.setAttribute('api.path', apiPath)

      const allowedPaths =
        allowedApiPaths instanceof Set
          ? allowedApiPaths
          : new Set(allowedApiPaths)
      if (!allowedPaths.has(apiPath)) {
        return this.responses.jsonResponse(
          { status: 404, message: 'Invalid API path' },
          404,
        )
      }

      let body: ShortenBody
      try {
        body = (await request.json()) as ShortenBody
      } catch (error) {
        logError('shorten.invalid_json', error, { api: { path: apiPath } })
        return this.responses.errorResponse('Invalid JSON format', 400, request)
      }

      const validated = await this.payloads.validate(body, request)
      if (validated.error) return validated.error

      const [errorCode, key]: SaveResult = await this.saveValidated(validated)
      if (errorCode === undefined) {
        log('info', 'shorten.created', {
          key,
          custom_slug: Boolean(validated.customSlug),
        })
        return this.responses.jsonResponse(
          { short_url: `${requestURL.origin}/${key}` },
          201,
        )
      }
      log('warn', 'shorten.save_failed', { error_code: errorCode })
      return this.respondToSaveError(errorCode, request)
    })
  }

  private saveValidated(validated: PayloadResult): Promise<SaveResult> {
    if (validated.routedValue !== undefined) {
      return this.links.saveUrl(
        validated.routedValue,
        validated.customSlug ?? null,
      )
    }
    return this.links.resolveShortKey(
      validated.longUrl as string,
      validated.customSlug ?? null,
    )
  }

  private respondToSaveError(
    errorCode: string,
    request: Request,
  ): Promise<Response> {
    if (errorCode === 'CUSTOM_SLUG_EXISTS') {
      return this.responses.errorResponse(
        'Custom slug already exists',
        400,
        request,
      )
    }
    if (errorCode === 'KV_ERROR') {
      return this.responses.errorResponse(
        'Database error occurred',
        500,
        request,
      )
    }
    return this.responses.errorResponse(
      'Error: Reach the KV write limitation',
      500,
      request,
    )
  }
}

export function createShortener({
  worker,
  endpoints,
  kv,
  routingSwitches = { isOn: async () => true },
}: {
  worker: WorkerSettings
  endpoints: Endpoints
  kv: KVNamespace
  routingSwitches?: RoutingSwitchesLike
}): Shortener {
  const responses = createResponses({ worker, endpoints })
  const store = new KvLinkStore(kv)
  const service = new ShortenService({
    responses,
    links: new LinkRepository(store, worker),
    payloads: new PayloadValidator({
      worker,
      reservedSlugSet: new Set(
        worker.reserved_slugs.map((s) => s.toLowerCase()),
      ),
      errorResponse: responses.errorResponse,
    }),
    redirects: new RedirectService({
      worker,
      endpoints,
      store,
      routingSwitches,
      notFound: responses.notFound,
      fetchInterstitial: responses.fetchInterstitial,
    }),
  })
  return {
    ...responses,
    handleShorten: (request, requestURL, options) =>
      service.handleShorten(request, requestURL, options),
    handleShortUrlRedirect: (request, path, params, suffix) =>
      service.handleShortUrlRedirect(request, path, params, suffix),
  }
}
