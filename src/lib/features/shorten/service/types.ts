import type { Responses } from '../../../shared/responses.ts'

export interface RoutingSwitchesLike {
  isOn(kind: string): Promise<boolean>
}

export interface ShortenBody {
  mode?: unknown
  enabled?: unknown
  custom_slug?: unknown
  variants?: unknown
  fallback?: unknown
  rules?: unknown
  url?: unknown
}

export interface SlugResult {
  customSlug?: string | null
  error?: Response
}

export interface PayloadResult {
  customSlug?: string | null
  routedValue?: string
  longUrl?: string
  error?: Response
}

export interface ShortenOptions {
  apiPath?: string
  allowedApiPaths?: Set<string> | string[]
}

export interface Shortener extends Responses {
  handleShorten(
    request: Request,
    requestURL: URL,
    options?: ShortenOptions,
  ): Promise<Response>
  handleShortUrlRedirect(
    request: Request,
    path: string,
    params: string,
    suffix?: string | null,
  ): Promise<Response>
}
