import { z } from 'zod'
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

export interface PayloadValidatorDependencies {
  worker: WorkerSettings
  reservedSlugSet: Set<string>
  errorResponse: Responses['errorResponse']
}

function slugFrom(value: unknown): string | null {
  if (!value) return null
  // Keep non-string values in their JSON form instead of Object's default string.
  return typeof value === 'string' ? value : JSON.stringify(value)
}

const shortenMode = z.enum(['single', 'ab', 'ip'], {
  error: 'Unknown mode. Use single, ab, or ip.',
})

const requiredUrl = z.unknown().refine(Boolean, {
  error: 'URL is required',
})

const singleUrl = requiredUrl.pipe(
  z.custom<string>((value) => isValidUrl(value), {
    error: 'Invalid URL format',
  }),
)

export class PayloadValidator {
  readonly worker: WorkerSettings
  readonly reservedSlugSet: Set<string>
  readonly errorResponse: Responses['errorResponse']

  constructor(dependencies: PayloadValidatorDependencies) {
    this.worker = dependencies.worker
    this.reservedSlugSet = dependencies.reservedSlugSet
    this.errorResponse = dependencies.errorResponse
  }

  validate(body: ShortenBody, request: Request): Promise<PayloadResult> {
    const enabled = body.enabled !== false
    const mode = shortenMode.safeParse(body.mode ?? 'single')
    if (!mode.success) {
      return this.badRequest(mode.error.issues[0]?.message ?? '', request)
    }

    if (mode.data === 'ab')
      return this.validateSplitMode(body, request, enabled)
    if (mode.data === 'ip') return this.validateIpMode(body, request, enabled)
    return this.validateSingleMode(body, request, enabled)
  }

  private async badRequest(
    message: string,
    request: Request,
  ): Promise<{ error: Response }> {
    return { error: await this.errorResponse(message, 400, request) }
  }

  private async validateCustomSlug(
    customSlug: string | null,
    request: Request,
  ): Promise<SlugResult> {
    if (!customSlug) return { customSlug: null }
    if (!this.worker.custom_link) {
      return this.badRequest('Custom URLs are disabled', request)
    }
    if (!isValidCustomSlug(customSlug, this.worker, this.reservedSlugSet)) {
      return this.badRequest('Invalid custom slug format', request)
    }
    return { customSlug }
  }

  private async validateSplitMode(
    body: ShortenBody,
    request: Request,
    enabled: boolean,
  ): Promise<PayloadResult> {
    const slug = await this.validateCustomSlug(
      slugFrom(body.custom_slug),
      request,
    )
    if (slug.error) return slug
    const checked = validateSplit(
      Array.isArray(body.variants) ? body.variants : [],
      body.fallback,
    )
    if (!checked.ok) return this.badRequest(checked.errors.join(' '), request)
    return {
      customSlug: slug.customSlug,
      routedValue: encodeSplitValue(
        checked.variants,
        enabled,
        checked.fallback,
      ),
    }
  }

  private async validateIpMode(
    body: ShortenBody,
    request: Request,
    enabled: boolean,
  ): Promise<PayloadResult> {
    const slug = await this.validateCustomSlug(
      slugFrom(body.custom_slug),
      request,
    )
    if (slug.error) return slug
    const fallbackCheck = validateFallback(body.fallback)
    if (!fallbackCheck.ok) {
      return this.badRequest(fallbackCheck.errors.join(' '), request)
    }
    const checked = validateIpRules(
      Array.isArray(body.rules) ? body.rules : [],
      fallbackCheck.fallback ?? body.url,
    )
    if (!checked.ok) return this.badRequest(checked.errors.join(' '), request)
    return {
      customSlug: slug.customSlug,
      routedValue: encodeRulesValue(checked.rules, checked.fallback, enabled),
    }
  }

  private async validateSingleMode(
    body: ShortenBody,
    request: Request,
    enabled: boolean,
  ): Promise<PayloadResult> {
    if (body.fallback) {
      return this.badRequest(
        'Single destinations have no fallback. A disabled link returns 404.',
        request,
      )
    }

    const url = singleUrl.safeParse(body.url)
    if (!url.success) {
      return this.badRequest(url.error.issues[0]?.message ?? '', request)
    }
    const longUrl = url.data

    const slug = await this.validateCustomSlug(
      slugFrom(body.custom_slug),
      request,
    )
    if (slug.error) return slug
    if (!enabled) {
      return {
        customSlug: slug.customSlug,
        routedValue: encodeLinkValue(singleLink(longUrl, false)),
      }
    }
    return { longUrl, customSlug: slug.customSlug }
  }
}
