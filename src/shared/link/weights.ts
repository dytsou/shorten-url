import { MAX_WEIGHT } from './constants.ts'
import type { LinkVariant } from './types.ts'

export function activeVariants(variants: LinkVariant[]): LinkVariant[] {
  return variants.filter((variant) => variant.enabled !== false)
}

export function fallbackWeight(variants: LinkVariant[]): number {
  return (
    MAX_WEIGHT -
    activeVariants(variants).reduce((sum, variant) => sum + variant.weight, 0)
  )
}

export function splitBuckets(
  variants: LinkVariant[],
  fallback: string | null,
): Array<{ url: string; weight: number }> {
  const active = activeVariants(variants)
  const rest = fallbackWeight(variants)
  return fallback && rest > 0
    ? [...active, { url: fallback, weight: rest }]
    : active
}

export async function pickVariant(
  variants: Array<{ url: string; weight: number }>,
  key: string,
  visitorId: string,
): Promise<string> {
  const total = variants.reduce((sum, variant) => sum + variant.weight, 0)
  const digest = await crypto.subtle.digest(
    'SHA-256',
    new TextEncoder().encode(`${visitorId}:${key}`),
  )
  const point = new DataView(digest).getUint32(0) % total
  let cumulative = 0
  for (const variant of variants) {
    cumulative += variant.weight
    if (point < cumulative) return variant.url
  }
  return variants.at(-1)?.url ?? ''
}
