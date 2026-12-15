import { isSafeDestination } from '../../../shared/safety.ts'
import { KEY_PATTERN, VARIANT_FIELDS } from './constants.ts'
import { isObject } from './normalize.ts'
import type { Obj } from './types.ts'

export function validateVariantValue(
  value: unknown,
  key: string,
): string | null {
  if (!isObject(value)) {
    return `${key} must contain an object value`
  }
  if (Object.keys(value).some((field) => field !== 'url')) {
    return `${key} contains unsupported fields`
  }
  if (!isSafeDestination(value.url))
    return `${key} must contain a valid safe HTTP(S) url`
  return null
}

export function validateVariant(
  variant: unknown,
  variantKeys: Set<unknown>,
  errors: string[],
): void {
  const item = (variant ?? {}) as Obj
  if (
    !variant ||
    Object.keys(item).some((field) => !VARIANT_FIELDS.has(field))
  ) {
    errors.push('variants contain unsupported fields')
  }
  if (item.value !== undefined && item.url !== undefined) {
    errors.push('variants must use one value field shape')
  }
  if (!variant || !KEY_PATTERN.test(String(item.key || ''))) {
    errors.push(
      'variant keys must use letters, numbers, hyphens, or underscores',
    )
    return
  }
  if (variantKeys.has(item.key)) errors.push('variant keys must be unique')
  variantKeys.add(item.key)
  const valueError = validateVariantValue(
    item.value || { url: item.url },
    String(item.key),
  )
  if (valueError) errors.push(valueError)
}

export function validateVariants(
  variants: unknown,
  errors: string[],
): Set<unknown> {
  if (!Array.isArray(variants) || variants.length === 0) {
    errors.push('at least one variant is required')
  }
  const variantKeys = new Set<unknown>()
  for (const variant of Array.isArray(variants) ? variants : []) {
    validateVariant(variant, variantKeys, errors)
  }
  return variantKeys
}

export function validateDescription(
  description: unknown,
  errors: string[],
): void {
  if (description === undefined || description === null) return
  if (typeof description !== 'string' || description.length > 512) {
    errors.push('description must be at most 512 characters')
  }
  if (
    typeof description === 'string' &&
    /<|>|javascript:|<\/?script/i.test(description)
  ) {
    errors.push('description contains unsupported markup')
  }
}
