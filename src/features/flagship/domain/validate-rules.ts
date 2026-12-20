import { z } from 'zod'
import { collectFirstIssue } from '../../../shared/schema.ts'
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
  isObject,
  normalizeCountry,
  ruleConditions,
} from './normalize.ts'
import type { ConditionInput, Obj } from './types.ts'

const CONDITION_FIELDS: ReadonlySet<string> = new Set([
  'attribute',
  'operator',
  'value',
])
const UNSUPPORTED_CONDITION = 'rule conditions contain unsupported fields'
const ATTRIBUTE_MESSAGE =
  'rule conditions must use a context attribute available to the Worker'
const OPERATOR_MESSAGE = 'rule conditions contain an unsupported operator'
const LIST_MESSAGE = 'in and not_in conditions need a list of non-empty values'
const TEXT_MESSAGE =
  'rule condition values must be non-empty strings up to 256 characters'
const COUNTRY_MESSAGE =
  'country condition values must be valid two-letter country codes'

const conditionShape = z.custom<Obj>(
  (value) =>
    isObject(value) &&
    Object.keys(value).every((field) => CONDITION_FIELDS.has(field)),
  { error: UNSUPPORTED_CONDITION },
)
const contextAttribute = z.custom<unknown>(
  (value) => CONTEXT_ATTRIBUTES.has(value),
  { error: ATTRIBUTE_MESSAGE },
)
const stringOperator = z.custom<unknown>(
  (value) => STRING_OPERATORS.has(value),
  { error: OPERATOR_MESSAGE },
)
const conditionText = z
  .string({ error: TEXT_MESSAGE })
  .refine(
    (text) => text.trim() !== '' && text.length <= MAX_CONDITION_VALUE_LENGTH,
    { error: TEXT_MESSAGE },
  )
const conditionList = z
  .array(
    z
      .string({ error: LIST_MESSAGE })
      .refine(
        (text) =>
          text.trim() !== '' && text.length <= MAX_CONDITION_VALUE_LENGTH,
        { error: LIST_MESSAGE },
      ),
    { error: LIST_MESSAGE },
  )
  .min(1, { error: LIST_MESSAGE })
  .max(MAX_CONDITION_VALUES, { error: LIST_MESSAGE })
const countryValues = z
  .array(z.unknown())
  .refine(
    (values) => values.every((value) => normalizeCountry(value) !== null),
    { error: COUNTRY_MESSAGE },
  )

export function validateCondition(condition: unknown, errors: string[]): void {
  if (!collectFirstIssue(conditionShape, condition, errors)) return
  const item = condition as ConditionInput
  collectFirstIssue(contextAttribute, item.attribute, errors)
  collectFirstIssue(stringOperator, item.operator, errors)
  collectFirstIssue(
    ARRAY_OPERATORS.has(item.operator) ? conditionList : conditionText,
    item.value,
    errors,
  )
  if (item.attribute === 'country') {
    collectFirstIssue(countryValues, conditionValues(item), errors)
  }
}

const ruleShape = z.custom<unknown>(
  (rule) =>
    Boolean(rule) &&
    Object.keys(rule as object).every((field) => RULE_FIELDS.has(field)),
  { error: 'rules contain unsupported fields' },
)
const conditionsField = z.custom<unknown>(
  (rule) => {
    const item = (rule ?? undefined) as Obj | undefined
    return item?.conditions === undefined || Array.isArray(item.conditions)
  },
  { error: 'rule conditions must be an array' },
)
const targetingShape = z.custom<unknown>(
  (rule) => {
    const item = (rule ?? undefined) as Obj | undefined
    return !(
      (Array.isArray(item?.countries) && item?.country !== undefined) ||
      (item?.conditions !== undefined &&
        (item?.countries !== undefined || item?.country !== undefined)) ||
      (item?.variant !== undefined && item?.serve_variation !== undefined)
    )
  },
  { error: 'rules must use one targeting field shape' },
)

export function validateRuleShape(rule: unknown, errors: string[]): void {
  collectFirstIssue(ruleShape, rule, errors)
  collectFirstIssue(conditionsField, rule, errors)
  collectFirstIssue(targetingShape, rule, errors)
}

const PRIORITY_MESSAGE = 'rule priorities must be unique positive integers'

export function validateRulePriorityAndVariant(
  rule: unknown,
  variantKeys: Set<unknown>,
  priorities: Set<unknown>,
  errors: string[],
): void {
  const item = (rule ?? undefined) as Obj | undefined
  const priority = item?.priority
  const priorityField = z
    .number({ error: PRIORITY_MESSAGE })
    .int({ error: PRIORITY_MESSAGE })
    .min(1, { error: PRIORITY_MESSAGE })
    .refine((value) => !priorities.has(value), { error: PRIORITY_MESSAGE })
  collectFirstIssue(priorityField, priority, errors)
  priorities.add(priority)
  const variantField = z.custom<unknown>((value) => variantKeys.has(value), {
    error: 'rule variant must exist',
  })
  collectFirstIssue(
    variantField,
    item?.variant || item?.serve_variation,
    errors,
  )
}

export function validateRuleConditions(
  conditions: ConditionInput[],
  errors: string[],
): void {
  collectFirstIssue(
    z
      .array(z.unknown(), {
        error: `rules can contain at most ${MAX_CONDITIONS_PER_RULE} conditions`,
      })
      .max(MAX_CONDITIONS_PER_RULE, {
        error: `rules can contain at most ${MAX_CONDITIONS_PER_RULE} conditions`,
      }),
    conditions,
    errors,
  )
  const conditionKeys = new Set<string>()
  for (const condition of conditions) {
    validateCondition(condition, errors)
    const key = JSON.stringify(condition)
    if (conditionKeys.has(key)) errors.push('rule conditions must be unique')
    conditionKeys.add(key)
  }
}

const ROLLOUT_MESSAGE =
  'rollout percentages must be between 0 and 100 with at most two decimals'

const rolloutPercentage = z
  .number({ error: ROLLOUT_MESSAGE })
  .min(0, { error: ROLLOUT_MESSAGE })
  .max(100, { error: ROLLOUT_MESSAGE })
  .refine((value) => Math.abs(value * 100 - Math.round(value * 100)) <= 1e-8, {
    error: ROLLOUT_MESSAGE,
  })

export function validateRuleRollout(rule: unknown, errors: string[]): void {
  const item = (rule ?? undefined) as Obj | undefined
  if (
    item?.rolloutPercentage === undefined ||
    item?.rolloutPercentage === null
  ) {
    return
  }
  collectFirstIssue(rolloutPercentage, item.rolloutPercentage, errors)
}

export function validateRule(
  rule: unknown,
  variantKeys: Set<unknown>,
  priorities: Set<unknown>,
  errors: string[],
): void {
  validateRuleShape(rule, errors)
  validateRulePriorityAndVariant(rule, variantKeys, priorities, errors)
  validateRuleConditions(ruleConditions(rule), errors)
  validateRuleRollout(rule, errors)
}

const rulesList = z
  .array(z.unknown(), { error: 'rules must be an array' })
  .optional()

export function validateRules(
  rules: unknown,
  variantKeys: Set<unknown>,
  errors: string[],
): void {
  collectFirstIssue(rulesList, rules, errors)
  const priorities = new Set<unknown>()
  for (const rule of Array.isArray(rules) ? rules : []) {
    validateRule(rule, variantKeys, priorities, errors)
  }
}
