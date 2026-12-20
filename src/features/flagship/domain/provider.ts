import { z } from 'zod'
import { isObject } from './normalize.ts'
import type { FlagDefinition, Obj, ValidationFailure } from './types.ts'
import { validateFlagDefinition } from './validate.ts'

export function toProviderFlag(definition: unknown): Obj | ValidationFailure {
  const validated = validateFlagDefinition(definition)
  if (!validated.ok) return validated
  const value = validated.value
  return {
    key: value.key,
    type: 'json',
    default_variation: value.defaultVariant,
    variations: Object.fromEntries(
      value.variants.map((variant) => [variant.key, variant.value]),
    ),
    rules: value.rules.map((rule) => ({
      priority: rule.priority,
      conditions: rule.conditions,
      ...(rule.rolloutPercentage === undefined
        ? {}
        : {
            rollout: {
              percentage: rule.rolloutPercentage,
              attribute: 'targetingKey',
            },
          }),
      serve_variation: rule.variant,
    })),
    description: value.description || null,
    enabled: value.enabled,
  }
}

const ROLLOUT_FIELDS: ReadonlySet<string> = new Set(['percentage', 'attribute'])

const providerRollout = z.custom<Obj>(
  (rollout) =>
    isObject(rollout) &&
    Object.keys(rollout).every((field) => ROLLOUT_FIELDS.has(field)) &&
    typeof rollout.percentage === 'number' &&
    (rollout.attribute === undefined || rollout.attribute === 'targetingKey'),
)

const providerRule = z.custom<Obj>((rule) => {
  const item = (rule ?? {}) as Obj
  const conditions = item.conditions ?? []
  const rollout = item.rollout
  return (
    Array.isArray(conditions) &&
    (rollout === undefined ||
      rollout === null ||
      providerRollout.safeParse(rollout).success)
  )
})

const providerRules = z.array(providerRule)

export function fromProviderFlag(flag: unknown): FlagDefinition | null {
  if (!flag || typeof flag !== 'object') return null
  const providerFlag = flag as Obj
  if (providerFlag.type && providerFlag.type !== 'json') return null
  if (!providerRules.safeParse(providerFlag.rules || []).success) return null
  const variants = Object.entries((providerFlag.variations || {}) as Obj).map(
    ([key, value]) => ({
      key,
      value,
    }),
  )
  const rules = ((providerFlag.rules || []) as unknown[]).map((rule) => {
    const item = rule as Obj
    const normalized: Obj = {
      priority: item.priority,
      variant: item.serve_variation,
      conditions: item.conditions || [],
    }
    if (item.rollout !== undefined && item.rollout !== null) {
      normalized.rolloutPercentage = (item.rollout as Obj).percentage
    }
    return normalized
  })
  const candidate = {
    key: providerFlag.key,
    description: providerFlag.description || '',
    enabled: providerFlag.enabled === true,
    defaultVariant: providerFlag.default_variation,
    variants,
    rules,
  }
  const validated = validateFlagDefinition(candidate)
  return validated.ok ? validated.value : null
}
