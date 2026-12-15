import { z } from 'zod'
import { ARRAY_OPERATORS, CONTEXT_ATTRIBUTES } from './constants.ts'
import type {
  ConditionInput,
  NormalizedRule,
  NormalizedVariant,
  Obj,
} from './types.ts'

export function isObject(value: unknown): value is Obj {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

const countryCode = z
  .string()
  .transform((text) => text.trim().toUpperCase())
  .pipe(z.string().regex(/^[A-Z]{2}$/))

export function normalizeCountry(country: unknown): string | null {
  const parsed = countryCode.safeParse(country)
  return parsed.success ? parsed.data : null
}

export function ruleCountries(rule: Obj | null | undefined): unknown[] {
  if (Array.isArray(rule?.countries)) return rule.countries
  if (rule?.country) return [rule.country]
  return []
}

export function ruleConditions(rule: unknown): ConditionInput[] {
  const item = (rule ?? undefined) as Obj | undefined
  if (Array.isArray(item?.conditions))
    return item.conditions as ConditionInput[]
  const countries = ruleCountries(item)
  return countries.length
    ? [
        {
          attribute: 'country',
          operator: 'in',
          value: countries.map(normalizeCountry),
        },
      ]
    : []
}

export function conditionValues(
  condition: ConditionInput | null | undefined,
): unknown[] {
  return Array.isArray(condition?.value) ? condition.value : [condition?.value]
}

export function normalizedVariant(variant: unknown): NormalizedVariant {
  const item = variant as Obj
  return {
    key: item.key as string,
    value: { url: ((item.value || { url: item.url }) as { url: string }).url },
  }
}

export function normalizeConditionValue(condition: ConditionInput): unknown {
  if (ARRAY_OPERATORS.has(condition.operator)) {
    return (condition.value as unknown[]).map((value) => {
      if (condition.attribute === 'country') return normalizeCountry(value)
      return (value as string).trim()
    })
  }
  if (condition.attribute === 'country')
    return normalizeCountry(condition.value)
  return (condition.value as string).trim()
}

export function normalizedRule(rule: unknown): NormalizedRule {
  const item = rule as Obj
  const normalized: NormalizedRule = {
    priority: item.priority as number,
    variant: (item.variant || item.serve_variation) as string,
    conditions: ruleConditions(rule).map((condition) => ({
      attribute: condition.attribute as string,
      operator: condition.operator as string,
      value: normalizeConditionValue(condition),
    })),
  }
  if (item.rolloutPercentage !== undefined && item.rolloutPercentage !== null) {
    normalized.rolloutPercentage = item.rolloutPercentage as number
  }
  return normalized
}

export function normalizedContext(
  contextOrCountry: unknown,
  targetingKey?: unknown,
): Obj {
  const context: Obj =
    contextOrCountry &&
    typeof contextOrCountry === 'object' &&
    !Array.isArray(contextOrCountry)
      ? (contextOrCountry as Obj)
      : { country: contextOrCountry }
  const normalized: Obj = {}
  for (const attribute of CONTEXT_ATTRIBUTES as Set<string>) {
    const value = context[attribute]
    if (typeof value !== 'string' || !value.trim()) continue
    normalized[attribute] =
      attribute === 'country' ? normalizeCountry(value) : value.trim()
  }
  const stableKey = context.targetingKey || targetingKey
  if (typeof stableKey === 'string' && stableKey)
    normalized.targetingKey = stableKey
  return normalized
}
