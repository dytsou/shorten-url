import { z } from 'zod'
import { SLUG_PATTERN, URL_PATTERN } from './constants.ts'
import type { WorkerSettings } from './types.ts'

const httpUrlSchema = z
  .string()
  .refine((url) => url.startsWith('h') && URL_PATTERN.test(url))

function customSlugSchema(
  worker: Pick<WorkerSettings, 'max_custom_slug_length' | 'reserved_slugs'>,
  reservedSlugs: Set<string> | readonly string[] = worker.reserved_slugs,
) {
  const reserved =
    reservedSlugs instanceof Set
      ? reservedSlugs
      : new Set(reservedSlugs.map((slugName) => slugName.toLowerCase()))
  return z
    .string()
    .regex(SLUG_PATTERN)
    .min(1)
    .max(worker.max_custom_slug_length)
    .refine((slug) => !reserved.has(slug.toLowerCase()))
}

// URL_PATTERN allows spaces in the path, so reject any whitespace here.
export function isValidUrl(url: unknown): url is string {
  return (
    typeof url === 'string' &&
    !/\s/.test(url) &&
    httpUrlSchema.safeParse(url).success
  )
}

export function isValidCustomSlug(
  slug: string,
  worker: Pick<WorkerSettings, 'max_custom_slug_length' | 'reserved_slugs'>,
  reservedSlugs: Set<string> | readonly string[] = worker.reserved_slugs,
): boolean {
  return customSlugSchema(worker, reservedSlugs).safeParse(slug).success
}

export function wantsJson(request: Request): boolean {
  const accept = request.headers.get('accept') || ''
  const contentType = request.headers.get('content-type') || ''
  return (
    accept.includes('application/json') ||
    contentType.includes('application/json')
  )
}
