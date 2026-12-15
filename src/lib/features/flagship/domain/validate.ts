import {
  DEFINITION_FIELDS,
  KEY_PATTERN,
  MAX_DEFINITION_BYTES,
  SHORTENING_FLAG_KEY,
} from './constants.ts'
import { isObject, normalizedRule, normalizedVariant } from './normalize.ts'
import type { FlagValidation } from './types.ts'
import { validateRules } from './validate-rules.ts'
import { validateDescription, validateVariants } from './validate-variants.ts'

export function byteLength(value: unknown): number {
  return new TextEncoder().encode(JSON.stringify(value)).byteLength
}

export function validateFlagDefinition(
  input: unknown,
  { expectedKey = SHORTENING_FLAG_KEY }: { expectedKey?: string } = {},
): FlagValidation {
  const errors: string[] = []
  if (!isObject(input)) {
    return { ok: false, errors: ['definition must be an object'] }
  }
  for (const field of Object.keys(input)) {
    if (!DEFINITION_FIELDS.has(field))
      errors.push(`unsupported field: ${field}`)
  }
  const key = (input.key || expectedKey) as string
  if (key !== expectedKey || !KEY_PATTERN.test(key))
    errors.push('invalid flag key')

  const variants = input.variants
  const variantKeys = validateVariants(variants, errors)

  const defaultVariant = (input.defaultVariant ||
    input.default_variation) as string
  if (!variantKeys.has(defaultVariant))
    errors.push('default variant must exist')

  if (typeof input.enabled !== 'boolean')
    errors.push('enabled must be a boolean')
  validateDescription(input.description, errors)
  validateRules(input.rules, variantKeys, errors)

  if (byteLength(input) > MAX_DEFINITION_BYTES)
    errors.push('definition is too large')
  if (errors.length) return { ok: false, errors }

  return {
    ok: true,
    errors: [],
    value: {
      key,
      description: (input.description || '') as string,
      enabled: input.enabled as boolean,
      defaultVariant,
      variants: (variants as unknown[]).map(normalizedVariant),
      rules: ((input.rules || []) as unknown[])
        .map(normalizedRule)
        .sort((a, b) => a.priority - b.priority),
    },
  }
}
