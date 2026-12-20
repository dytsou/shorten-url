import { z } from 'zod'
import { isSafeDestination } from '../../../shared/safety.ts'
import {
  addIssue,
  collectFirstIssue,
  collectIssues,
} from '../../../shared/schema.ts'
import { KEY_PATTERN, VARIANT_FIELDS } from './constants.ts'
import { isObject } from './normalize.ts'
import type { Obj } from './types.ts'

const VARIANT_KEY_MESSAGE =
  'variant keys must use letters, numbers, hyphens, or underscores'
const MISSING_VARIANTS_MESSAGE = 'at least one variant is required'
const DESCRIPTION_LENGTH_MESSAGE = 'description must be at most 512 characters'
const DESCRIPTION_MARKUP_MESSAGE = 'description contains unsupported markup'
const DESCRIPTION_MARKUP = /<|>|javascript:|<\/?script/i

function variantValueSchema(key: string) {
  return z.unknown().superRefine((value, ctx) => {
    if (!isObject(value)) {
      addIssue(ctx, `${key} must contain an object value`)
      return
    }
    if (Object.keys(value).some((field) => field !== 'url')) {
      addIssue(ctx, `${key} contains unsupported fields`)
      return
    }
    if (!isSafeDestination(value.url)) {
      addIssue(ctx, `${key} must contain a valid safe HTTP(S) url`)
    }
  })
}

export function validateVariantValue(
  value: unknown,
  key: string,
): string | null {
  const errors: string[] = []
  collectFirstIssue(variantValueSchema(key), value, errors)
  return errors[0] ?? null
}

function stringOrEmpty(value: unknown): string {
  return typeof value === 'string' ? value : ''
}

function variantSchema(variantKeys: Set<unknown>) {
  return z.unknown().superRefine((variant, ctx) => {
    const item = (variant ?? {}) as Obj
    if (
      !variant ||
      Object.keys(item).some((field) => !VARIANT_FIELDS.has(field))
    ) {
      addIssue(ctx, 'variants contain unsupported fields')
    }
    if (item.value !== undefined && item.url !== undefined) {
      addIssue(ctx, 'variants must use one value field shape')
    }
    if (!variant || !KEY_PATTERN.test(stringOrEmpty(item.key))) {
      addIssue(ctx, VARIANT_KEY_MESSAGE)
      return
    }
    if (variantKeys.has(item.key)) addIssue(ctx, 'variant keys must be unique')
    variantKeys.add(item.key)
    const valueError = validateVariantValue(
      item.value || { url: item.url },
      String(item.key),
    )
    if (valueError) addIssue(ctx, valueError)
  })
}

const variantListSchema = z
  .array(z.unknown(), { error: MISSING_VARIANTS_MESSAGE })
  .min(1, { error: MISSING_VARIANTS_MESSAGE })

export function validateFlagVariants(
  variants: unknown,
  errors: string[],
): Set<unknown> {
  collectFirstIssue(variantListSchema, variants, errors)
  const variantKeys = new Set<unknown>()
  for (const variant of Array.isArray(variants) ? variants : []) {
    collectIssues(variantSchema(variantKeys), variant, errors)
  }
  return variantKeys
}

const descriptionSchema = z
  .string({ error: DESCRIPTION_LENGTH_MESSAGE })
  .max(512, { error: DESCRIPTION_LENGTH_MESSAGE })
  .refine((text) => !DESCRIPTION_MARKUP.test(text), {
    error: DESCRIPTION_MARKUP_MESSAGE,
  })

export function validateDescription(
  description: unknown,
  errors: string[],
): void {
  if (description === undefined || description === null) return
  collectIssues(descriptionSchema, description, errors)
}
