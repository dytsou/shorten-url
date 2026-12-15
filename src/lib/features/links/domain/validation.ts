import { isValidUrl } from '../../../shared/validate.ts'
import { MAX_WEIGHT } from './constants.ts'
import { parseCidr } from './ip.ts'
import type { LinkRule, LinkVariant, RowInput, Validation } from './types.ts'
import { activeVariants } from './weights.ts'

export function validateFallback(
  value: unknown,
): Validation<{ fallback: string | null }> {
  const url = String(value ?? '').trim()
  if (!url) return { ok: true, fallback: null }
  if (!isValidUrl(url))
    return { ok: false, errors: [`Invalid fallback URL: ${url}`] }
  return { ok: true, fallback: url }
}

export function validateVariants(
  rows: RowInput[],
): Validation<{ variants: LinkVariant[] }> {
  const errors: string[] = []
  const variants: LinkVariant[] = []
  for (const row of rows) {
    const url = String(row.url ?? '').trim()
    const weightText = String(row.weight ?? '').trim()
    if (!url && !weightText) continue
    if (!url) {
      errors.push('Each destination needs a URL.')
      continue
    }
    if (!isValidUrl(url)) {
      errors.push(`Invalid destination URL: ${url}`)
      continue
    }
    const weight = Number(weightText)
    if (!Number.isInteger(weight) || weight < 1 || weight > MAX_WEIGHT) {
      errors.push(`Weights must be whole numbers from 1 to ${MAX_WEIGHT}.`)
      continue
    }
    variants.push({ url, weight, enabled: row.enabled !== false })
  }
  if (variants.length === 0) errors.push('Add at least one destination URL.')
  const total = activeVariants(variants).reduce(
    (sum, variant) => sum + variant.weight,
    0,
  )
  if (total > MAX_WEIGHT) {
    errors.push(
      `Enabled destinations add up to ${total}. They must total ${MAX_WEIGHT} or less; the fallback gets the rest.`,
    )
  }
  return errors.length ? { ok: false, errors } : { ok: true, variants }
}

export function validateSplit(
  rows: RowInput[],
  fallbackValue: unknown,
): Validation<{ variants: LinkVariant[]; fallback: string | null }> {
  const checked = validateVariants(rows)
  const fallback = validateFallback(fallbackValue)
  const errors = [
    ...(checked.ok ? [] : checked.errors),
    ...(fallback.ok ? [] : fallback.errors),
  ]
  if (checked.ok && fallback.ok && !fallback.fallback) {
    errors.push(
      'A/B links need a fallback destination. It takes the weight the enabled destinations leave unused, and every visitor while the A/B test switch is off.',
    )
  }
  if (!checked.ok || !fallback.ok || errors.length > 0)
    return { ok: false, errors }
  return { ok: true, variants: checked.variants, fallback: fallback.fallback }
}

export function validateIpRules(
  rows: RowInput[],
  fallbackUrl: unknown,
): Validation<{ rules: LinkRule[]; fallback: string }> {
  const errors: string[] = []
  const rules: LinkRule[] = []
  for (const row of rows) {
    const cidr = String(row.cidr ?? '').trim()
    const url = String(row.url ?? '').trim()
    if (!cidr && !url) continue
    if (!cidr || !url) {
      errors.push(
        'Each IP rule needs an address or range and a destination URL.',
      )
      continue
    }
    if (!parseCidr(cidr)) {
      errors.push(`Invalid IP address or range: ${cidr}`)
      continue
    }
    if (!isValidUrl(url)) {
      errors.push(`Invalid destination URL: ${url}`)
      continue
    }
    rules.push({ cidr, url, enabled: row.enabled !== false })
  }
  const fallback = String(fallbackUrl ?? '').trim()
  if (!fallback)
    errors.push('Set a default destination for visitors who match no rule.')
  else if (!isValidUrl(fallback))
    errors.push(`Invalid default destination URL: ${fallback}`)
  if (rules.length === 0) errors.push('Add at least one IP rule.')
  return errors.length ? { ok: false, errors } : { ok: true, rules, fallback }
}
