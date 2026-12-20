import { z } from 'zod'
import {
  addIssue,
  collectFirstIssue,
  collectIssues,
} from '../../../shared/schema.ts'
import {
  DEFINITION_FIELDS,
  KEY_PATTERN,
  MAX_DEFINITION_BYTES,
  SHORTENING_FLAG_KEY,
} from './constants.ts'
import { isObject, normalizedRule, normalizedVariant } from './normalize.ts'
import type { FlagValidation, Obj } from './types.ts'
import { validateRules } from './validate-rules.ts'
import {
  validateDescription,
  validateFlagVariants,
} from './validate-variants.ts'

export function byteLength(value: unknown): number {
  return new TextEncoder().encode(JSON.stringify(value)).byteLength
}

const objectShape = z.custom<Obj>(isObject, {
  error: 'definition must be an object',
})

const fieldShape = z.custom<Obj>(isObject).superRefine((input, ctx) => {
  for (const field of Object.keys(input)) {
    if (!DEFINITION_FIELDS.has(field)) {
      addIssue(ctx, `unsupported field: ${field}`)
    }
  }
})

function flagKeyShape(expectedKey: string) {
  return z.custom<string>(
    (value) => value === expectedKey && KEY_PATTERN.test(value),
    { error: 'invalid flag key' },
  )
}

function defaultVariantShape(variantKeys: Set<unknown>) {
  return z.custom<unknown>((value) => variantKeys.has(value), {
    error: 'default variant must exist',
  })
}

const enabledShape = z.boolean({ error: 'enabled must be a boolean' })

const sizeShape = z.custom<unknown>(
  (value) => byteLength(value) <= MAX_DEFINITION_BYTES,
  { error: 'definition is too large' },
)

export function validateFlagDefinition(
  input: unknown,
  { expectedKey = SHORTENING_FLAG_KEY }: { expectedKey?: string } = {},
): FlagValidation {
  const errors: string[] = []
  if (!collectFirstIssue(objectShape, input, errors)) {
    return { ok: false, errors }
  }
  const definition = input as Obj
  collectIssues(fieldShape, definition, errors)

  const key = (definition.key || expectedKey) as string
  collectFirstIssue(flagKeyShape(expectedKey), key, errors)

  const variants = definition.variants
  const variantKeys = validateFlagVariants(variants, errors)

  const defaultVariant = (definition.defaultVariant ||
    definition.default_variation) as string
  collectFirstIssue(defaultVariantShape(variantKeys), defaultVariant, errors)

  collectFirstIssue(enabledShape, definition.enabled, errors)
  validateDescription(definition.description, errors)
  validateRules(definition.rules, variantKeys, errors)
  collectFirstIssue(sizeShape, input, errors)
  if (errors.length) return { ok: false, errors }

  return {
    ok: true,
    errors: [],
    value: {
      key,
      description: (definition.description || '') as string,
      enabled: definition.enabled as boolean,
      defaultVariant,
      variants: (variants as unknown[]).map(normalizedVariant),
      rules: ((definition.rules || []) as unknown[])
        .map(normalizedRule)
        .toSorted((a, b) => a.priority - b.priority),
    },
  }
}
