import { z } from 'zod'
import { isValidUrl } from '../validate.ts'
import { MAX_WEIGHT } from './constants.ts'
import { parseCidr } from './ip.ts'
import type { LinkRule, LinkVariant, RowInput, Validation } from './types.ts'
import { activeVariants } from './weights.ts'

type RowOutcome<T> = { value: T } | { error: string } | 'blank'

const WEIGHT_MESSAGE = `Weights must be whole numbers from 1 to ${MAX_WEIGHT}.`

const trimmedText = z.unknown().transform((value) => String(value ?? '').trim())

const destinationUrl = z.string().refine(isValidUrl, {
  error: (issue) => `Invalid destination URL: ${String(issue.input)}`,
})

const variantUrl = z
  .string()
  .min(1, { error: 'Each destination needs a URL.' })
  .pipe(destinationUrl)

const variantWeight = z
  .string()
  .transform((text) => Number(text))
  .pipe(
    z
      .number({ error: WEIGHT_MESSAGE })
      .int({ error: WEIGHT_MESSAGE })
      .min(1, { error: WEIGHT_MESSAGE })
      .max(MAX_WEIGHT, { error: WEIGHT_MESSAGE }),
  )

const ipRange = z.string().refine((text) => parseCidr(text) !== null, {
  error: (issue) => `Invalid IP address or range: ${String(issue.input)}`,
})

const fallbackDestination = z
  .string()
  .refine((url) => url === '' || isValidUrl(url), {
    error: (issue) => `Invalid fallback URL: ${String(issue.input)}`,
  })

const defaultDestination = z
  .string()
  .min(1, {
    error: 'Set a default destination for visitors who match no rule.',
  })
  .pipe(
    z.string().refine(isValidUrl, {
      error: (issue) =>
        `Invalid default destination URL: ${String(issue.input)}`,
    }),
  )

function failureMessage(error: z.ZodError): string {
  return error.issues[0]?.message ?? ''
}

export function validateFallback(
  value: unknown,
): Validation<{ fallback: string | null }> {
  const parsed = fallbackDestination.safeParse(trimmedText.parse(value))
  if (!parsed.success)
    return { ok: false, errors: [failureMessage(parsed.error)] }
  return { ok: true, fallback: parsed.data || null }
}

function collectRows<T>(
  rows: RowInput[],
  parseRow: (row: RowInput) => RowOutcome<T>,
): { values: T[]; errors: string[] } {
  const values: T[] = []
  const errors: string[] = []
  for (const row of rows) {
    const outcome = parseRow(row)
    if (outcome === 'blank') continue
    if ('error' in outcome) errors.push(outcome.error)
    else values.push(outcome.value)
  }
  return { values, errors }
}

function parseVariantRow(row: RowInput): RowOutcome<LinkVariant> {
  const url = trimmedText.parse(row.url)
  const weightText = trimmedText.parse(row.weight)
  if (!url && !weightText) return 'blank'
  const destination = variantUrl.safeParse(url)
  if (!destination.success) return { error: failureMessage(destination.error) }
  const weight = variantWeight.safeParse(weightText)
  if (!weight.success) return { error: failureMessage(weight.error) }
  return {
    value: {
      url: destination.data,
      weight: weight.data,
      enabled: row.enabled !== false,
    },
  }
}

function parseIpRuleRow(row: RowInput): RowOutcome<LinkRule> {
  const cidr = trimmedText.parse(row.cidr)
  const url = trimmedText.parse(row.url)
  if (!cidr && !url) return 'blank'
  if (!cidr || !url) {
    return {
      error: 'Each IP rule needs an address or range and a destination URL.',
    }
  }
  const range = ipRange.safeParse(cidr)
  if (!range.success) return { error: failureMessage(range.error) }
  const destination = destinationUrl.safeParse(url)
  if (!destination.success) return { error: failureMessage(destination.error) }
  return { value: { cidr, url, enabled: row.enabled !== false } }
}

export function validateVariants(
  rows: RowInput[],
): Validation<{ variants: LinkVariant[] }> {
  const { values: variants, errors } = collectRows(rows, parseVariantRow)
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
  if (!checked.ok || !fallback.ok || errors.length > 0) {
    return { ok: false, errors }
  }
  return { ok: true, variants: checked.variants, fallback: fallback.fallback }
}

export function validateIpRules(
  rows: RowInput[],
  fallbackUrl: unknown,
): Validation<{ rules: LinkRule[]; fallback: string }> {
  const { values: rules, errors } = collectRows(rows, parseIpRuleRow)
  const fallback = trimmedText.parse(fallbackUrl)
  const destination = defaultDestination.safeParse(fallback)
  if (!destination.success) errors.push(failureMessage(destination.error))
  if (rules.length === 0) errors.push('Add at least one IP rule.')
  return errors.length ? { ok: false, errors } : { ok: true, rules, fallback }
}
