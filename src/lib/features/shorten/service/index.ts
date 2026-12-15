import { log, logError, traceSpan } from '../../../shared/observability.ts'
import { createResponses, type Responses } from '../../../shared/responses.ts'
import type { Endpoints, WorkerSettings } from '../../../shared/types.ts'
import { createPayloadValidator } from './payload.ts'
import { createRedirectHandler } from './redirect.ts'
import { createKvStore, type SaveResult } from './repository.ts'
import type {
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
  const responses: Responses = createResponses({ worker, endpoints })
  const kvStore = createKvStore({ worker, kv })
  const reservedSlugSet = new Set(
    worker.reserved_slugs.map((s) => s.toLowerCase()),
  )
  const { jsonResponse, errorResponse, notFound, fetchInterstitial } = responses
  const { resolveShortKey, saveUrl } = kvStore
  const validateShortenPayload = createPayloadValidator({
    worker,
    reservedSlugSet,
    errorResponse,
  })
  const handleShortUrlRedirect = createRedirectHandler({
    worker,
    endpoints,
    kv,
    routingSwitches,
    notFound,
    fetchInterstitial,
  })

  function respondToSaveError(
    errorCode: string,
    request: Request,
  ): Promise<Response> {
    if (errorCode === 'CUSTOM_SLUG_EXISTS') {
      return errorResponse('Custom slug already exists', 400, request)
    }
    if (errorCode === 'KV_ERROR') {
      return errorResponse('Database error occurred', 500, request)
    }
    return errorResponse('Error: Reach the KV write limitation', 500, request)
  }

  async function handleShorten(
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
        return jsonResponse({ status: 404, message: 'Invalid API path' }, 404)
      }

      let body: ShortenBody
      try {
        body = (await request.json()) as ShortenBody
      } catch (error) {
        logError('shorten.invalid_json', error, { api: { path: apiPath } })
        return errorResponse('Invalid JSON format', 400, request)
      }

      const validated = await validateShortenPayload(body, request)
      if (validated.error) return validated.error

      const [errorCode, key]: SaveResult =
        validated.routedValue !== undefined
          ? await saveUrl(validated.routedValue, validated.customSlug ?? null)
          : await resolveShortKey(
              validated.longUrl as string,
              validated.customSlug ?? null,
            )
      if (errorCode === undefined) {
        log('info', 'shorten.created', {
          key,
          custom_slug: Boolean(validated.customSlug),
        })
        return jsonResponse({ short_url: `${requestURL.origin}/${key}` }, 201)
      }
      log('warn', 'shorten.save_failed', { error_code: errorCode })
      return respondToSaveError(errorCode, request)
    })
  }

  return {
    ...responses,
    handleShorten,
    handleShortUrlRedirect,
  }
}
