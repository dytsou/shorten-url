import { normalizedContext, ruleConditions } from './normalize.ts'
import type {
  FlagDefinition,
  FlagEvaluation,
  NormalizedCondition,
  Obj,
} from './types.ts'

export function conditionMatches(
  condition: NormalizedCondition,
  context: Obj,
): boolean {
  const actual = context[condition.attribute]
  if (actual === undefined || actual === null) return false
  const actualText = actual as string
  if (condition.operator === 'equals') return actual === condition.value
  if (condition.operator === 'not_equals') return actual !== condition.value
  if (condition.operator === 'contains')
    return actualText.includes(condition.value as string)
  if (condition.operator === 'starts_with') {
    return actualText.startsWith(condition.value as string)
  }
  if (condition.operator === 'ends_with')
    return actualText.endsWith(condition.value as string)
  if (condition.operator === 'in')
    return (condition.value as unknown[]).includes(actual)
  if (condition.operator === 'not_in')
    return !(condition.value as unknown[]).includes(actual)
  return false
}

export function percentageBucket(targetingKey: string): number {
  let hash = 2166136261
  for (const byte of new TextEncoder().encode(targetingKey)) {
    hash = Math.imul(hash ^ byte, 16777619)
  }
  return ((hash >>> 0) / 0x100000000) * 100
}

export function evaluateFlagDefinition(
  definition: FlagDefinition | null | undefined,
  contextOrCountry: unknown,
  targetingKey?: unknown,
): FlagEvaluation {
  const context = normalizedContext(contextOrCountry, targetingKey)
  const normalizedCountry =
    (context.country as string | null | undefined) || null
  if (!definition?.enabled) {
    return {
      outcome: 'unpublished',
      country: normalizedCountry,
      fallbackReason: 'disabled',
    }
  }
  for (const rule of definition.rules || []) {
    if (
      !ruleConditions(rule).every((condition) =>
        conditionMatches(condition as NormalizedCondition, context),
      )
    ) {
      continue
    }
    if (rule.rolloutPercentage !== undefined) {
      if (
        typeof context.targetingKey !== 'string' ||
        !context.targetingKey ||
        percentageBucket(context.targetingKey) >= rule.rolloutPercentage
      ) {
        continue
      }
    }
    const variant = definition.variants.find(
      (item) => item.key === rule.variant,
    )
    if (variant) {
      return {
        outcome: 'matched',
        country: normalizedCountry,
        variant: variant.key,
        destination: variant.value.url,
      }
    }
  }
  return {
    outcome: 'unmatched',
    country: normalizedCountry,
    fallbackReason: normalizedCountry ? 'no_match' : 'missing_country',
  }
}
