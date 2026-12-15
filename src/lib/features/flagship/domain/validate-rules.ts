import {
  ARRAY_OPERATORS,
  CONTEXT_ATTRIBUTES,
  MAX_CONDITION_VALUE_LENGTH,
  MAX_CONDITION_VALUES,
  MAX_CONDITIONS_PER_RULE,
  RULE_FIELDS,
  STRING_OPERATORS,
} from './constants.ts'
import {
  conditionValues,
  normalizeCountry,
  ruleConditions,
} from './normalize.ts'
import type { ConditionInput, Obj } from './types.ts'

function isConditionText(value: unknown): boolean {
  return (
    typeof value === 'string' &&
    value.trim() !== '' &&
    value.length <= MAX_CONDITION_VALUE_LENGTH
  )
}

function isConditionList(value: unknown): boolean {
  return (
    Array.isArray(value) &&
    value.length > 0 &&
    value.length <= MAX_CONDITION_VALUES &&
    value.every(isConditionText)
  )
}

export function validateCondition(condition: unknown, errors: string[]): void {
  const allowedFields = new Set(['attribute', 'operator', 'value'])
  if (
    !condition ||
    typeof condition !== 'object' ||
    Array.isArray(condition) ||
    Object.keys(condition).some((field) => !allowedFields.has(field))
  ) {
    errors.push('rule conditions contain unsupported fields')
    return
  }
  const item = condition as ConditionInput
  if (!CONTEXT_ATTRIBUTES.has(item.attribute)) {
    errors.push(
      'rule conditions must use a context attribute available to the Worker',
    )
  }
  if (!STRING_OPERATORS.has(item.operator)) {
    errors.push('rule conditions contain an unsupported operator')
  }

  if (ARRAY_OPERATORS.has(item.operator)) {
    if (!isConditionList(item.value)) {
      errors.push('in and not_in conditions need a list of non-empty values')
    }
  } else if (!isConditionText(item.value)) {
    errors.push(
      'rule condition values must be non-empty strings up to 256 characters',
    )
  }

  if (item.attribute === 'country') {
    const values = conditionValues(item)
    if (values.some((value) => !normalizeCountry(value))) {
      errors.push(
        'country condition values must be valid two-letter country codes',
      )
    }
  }
}

export function validateRuleShape(rule: unknown, errors: string[]): void {
  const item = (rule ?? undefined) as Obj | undefined
  if (!rule || Object.keys(rule).some((field) => !RULE_FIELDS.has(field))) {
    errors.push('rules contain unsupported fields')
  }
  if (item?.conditions !== undefined && !Array.isArray(item.conditions)) {
    errors.push('rule conditions must be an array')
  }
  if (
    (Array.isArray(item?.countries) && item.country !== undefined) ||
    (item?.conditions !== undefined &&
      (item.countries !== undefined || item.country !== undefined)) ||
    (item?.variant !== undefined && item.serve_variation !== undefined)
  ) {
    errors.push('rules must use one targeting field shape')
  }
}

export function validateRulePriorityAndVariant(
  rule: unknown,
  variantKeys: Set<unknown>,
  priorities: Set<unknown>,
  errors: string[],
): void {
  const item = (rule ?? undefined) as Obj | undefined
  const priority = item?.priority
  if (
    !Number.isInteger(priority) ||
    (priority as number) < 1 ||
    priorities.has(priority)
  ) {
    errors.push('rule priorities must be unique positive integers')
  }
  priorities.add(priority)
  if (!variantKeys.has(item?.variant || item?.serve_variation)) {
    errors.push('rule variant must exist')
  }
}

export function validateRuleConditions(
  conditions: ConditionInput[],
  errors: string[],
): void {
  if (conditions.length > MAX_CONDITIONS_PER_RULE) {
    errors.push(
      `rules can contain at most ${MAX_CONDITIONS_PER_RULE} conditions`,
    )
  }
  const conditionKeys = new Set<string>()
  for (const condition of conditions) {
    validateCondition(condition, errors)
    const key = JSON.stringify(condition)
    if (conditionKeys.has(key)) errors.push('rule conditions must be unique')
    conditionKeys.add(key)
  }
}

export function validateRuleRollout(rule: unknown, errors: string[]): void {
  const item = (rule ?? undefined) as Obj | undefined
  const hasRollout =
    item?.rolloutPercentage !== undefined && item?.rolloutPercentage !== null
  if (hasRollout) {
    const percentage = item?.rolloutPercentage
    if (
      typeof percentage !== 'number' ||
      !Number.isFinite(percentage) ||
      percentage < 0 ||
      percentage > 100 ||
      Math.abs(percentage * 100 - Math.round(percentage * 100)) > 1e-8
    ) {
      errors.push(
        'rollout percentages must be between 0 and 100 with at most two decimals',
      )
    }
  }
}

export function validateRule(
  rule: unknown,
  variantKeys: Set<unknown>,
  priorities: Set<unknown>,
  errors: string[],
): void {
  validateRuleShape(rule, errors)
  validateRulePriorityAndVariant(rule, variantKeys, priorities, errors)
  const conditions = ruleConditions(rule)
  validateRuleConditions(conditions, errors)
  validateRuleRollout(rule, errors)
}

export function validateRules(
  rules: unknown,
  variantKeys: Set<unknown>,
  errors: string[],
): void {
  if (rules !== undefined && !Array.isArray(rules)) {
    errors.push('rules must be an array')
  }
  const priorities = new Set<unknown>()
  for (const rule of Array.isArray(rules) ? rules : []) {
    validateRule(rule, variantKeys, priorities, errors)
  }
}
