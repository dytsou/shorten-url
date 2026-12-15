import { SLUG_PATTERN, URL_PATTERN } from './constants.ts'
import type { WorkerSettings } from './types.ts'

export function isValidUrl(url: unknown): url is string {
  return typeof url === 'string' && url.startsWith('h') && URL_PATTERN.test(url)
}

export function isValidCustomSlug(
  slug: string,
  worker: Pick<WorkerSettings, 'max_custom_slug_length' | 'reserved_slugs'>,
  reservedSlugs: Set<string> | readonly string[] = worker.reserved_slugs,
): boolean {
  const reserved =
    reservedSlugs instanceof Set
      ? reservedSlugs
      : new Set(reservedSlugs.map((slugName) => slugName.toLowerCase()))
  return (
    SLUG_PATTERN.test(slug) &&
    slug.length >= 1 &&
    slug.length <= worker.max_custom_slug_length &&
    !reserved.has(slug.toLowerCase())
  )
}

export function wantsJson(request: Request): boolean {
  const accept = request.headers.get('accept') || ''
  const contentType = request.headers.get('content-type') || ''
  return (
    accept.includes('application/json') ||
    contentType.includes('application/json')
  )
}
