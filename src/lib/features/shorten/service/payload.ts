import {
  encodeLinkValue,
  encodeRulesValue,
  encodeSplitValue,
  singleLink,
  validateFallback,
  validateIpRules,
  validateSplit,
} from '../../../shared/link/index.ts'
import type { Responses } from '../../../shared/responses.ts'
import type { WorkerSettings } from '../../../shared/types.ts'
import { isValidCustomSlug, isValidUrl } from '../../../shared/validate.ts'
import type { PayloadResult, ShortenBody, SlugResult } from './types.ts'

export type PayloadValidator = (
  body: ShortenBody,
  request: Request,
) => Promise<PayloadResult>

function slugFrom(value: unknown): string | null {
  return value ? String(value) : null
}

export function createPayloadValidator({
  worker,
  reservedSlugSet,
  errorResponse,
}: {
  worker: WorkerSettings
  reservedSlugSet: Set<string>
  errorResponse: Responses['errorResponse']
}): PayloadValidator {
  async function badRequest(
    message: string,
    request: Request,
  ): Promise<{ error: Response }> {
    return { error: await errorResponse(message, 400, request) }
  }

  async function validateCustomSlug(
    customSlug: string | null,
    request: Request,
  ): Promise<SlugResult> {
    if (!customSlug) return { customSlug: null }
    if (!worker.custom_link) {
      return badRequest('Custom URLs are disabled', request)
    }
    if (!isValidCustomSlug(customSlug, worker, reservedSlugSet)) {
      return badRequest('Invalid custom slug format', request)
    }
    return { customSlug }
  }

  async function validateSplitMode(
    body: ShortenBody,
    request: Request,
    enabled: boolean,
  ) {
    const slug = await validateCustomSlug(slugFrom(body.custom_slug), request)
    if (slug.error) return slug
    const checked = validateSplit(
      Array.isArray(body.variants) ? body.variants : [],
      body.fallback,
    )
    if (!checked.ok) return badRequest(checked.errors.join(' '), request)
    return {
      customSlug: slug.customSlug,
      routedValue: encodeSplitValue(
        checked.variants,
        enabled,
        checked.fallback,
      ),
    }
  }

  async function validateIpMode(
    body: ShortenBody,
    request: Request,
    enabled: boolean,
  ) {
    const slug = await validateCustomSlug(slugFrom(body.custom_slug), request)
    if (slug.error) return slug
    const fallbackCheck = validateFallback(body.fallback)
    if (!fallbackCheck.ok) {
      return badRequest(fallbackCheck.errors.join(' '), request)
    }
    const checked = validateIpRules(
      Array.isArray(body.rules) ? body.rules : [],
      fallbackCheck.fallback ?? body.url,
    )
    if (!checked.ok) return badRequest(checked.errors.join(' '), request)
    return {
      customSlug: slug.customSlug,
      routedValue: encodeRulesValue(checked.rules, checked.fallback, enabled),
    }
  }

  async function validateSingleMode(
    body: ShortenBody,
    request: Request,
    enabled: boolean,
  ): Promise<PayloadResult> {
    if (body.fallback) {
      return badRequest(
        'Single destinations have no fallback. A disabled link returns 404.',
        request,
      )
    }

    const longUrl = body.url
    if (!longUrl) return badRequest('URL is required', request)
    if (!isValidUrl(longUrl)) return badRequest('Invalid URL format', request)

    const slug = await validateCustomSlug(slugFrom(body.custom_slug), request)
    if (slug.error) return slug
    if (!enabled) {
      return {
        customSlug: slug.customSlug,
        routedValue: encodeLinkValue(singleLink(longUrl, false)),
      }
    }
    return { longUrl, customSlug: slug.customSlug }
  }

  return async function validateShortenPayload(
    body: ShortenBody,
    request: Request,
  ): Promise<PayloadResult> {
    const mode = body.mode ?? 'single'
    const enabled = body.enabled !== false

    if (mode === 'ab') return validateSplitMode(body, request, enabled)
    if (mode === 'ip') return validateIpMode(body, request, enabled)
    if (mode !== 'single') {
      return badRequest('Unknown mode. Use single, ab, or ip.', request)
    }
    return validateSingleMode(body, request, enabled)
  }
}
