import {
  validateIpRules,
  validateSplit,
} from '../../../src/lib/shared/link/validation.ts'
import {
  isValidCustomSlug,
  isValidUrl,
} from '../../../src/lib/shared/validate.ts'
import type { IpRuleInput, SplitDestinationInput } from '../api/index.ts'
import type { SlugRules } from './slug-rules.ts'

export interface ShortenRuleInput {
  advanced: boolean
  mode: 'ab' | 'ip'
  url: string
  destinations: SplitDestinationInput[]
  rules: IpRuleInput[]
  fallback: string
  slug: string
  slugRules: SlugRules
}

// Same checks the Worker runs on POST /, so the button and the server agree.
export function slugProblems(slug: string, rules: SlugRules): string[] {
  const value = slug.trim()
  if (!value) return []
  if (!rules.customLink)
    return ['Custom slugs are turned off on this deployment.']
  const valid = isValidCustomSlug(value, {
    max_custom_slug_length: rules.maxLength,
    reserved_slugs: rules.reservedSlugs,
  })
  return valid
    ? []
    : [
        `Custom slugs use letters, numbers, hyphens, or underscores, up to ${rules.maxLength} characters, and cannot be a reserved word.`,
      ]
}

export function shortenProblems(input: ShortenRuleInput): string[] {
  return [
    ...destinationProblems(input),
    ...slugProblems(input.slug, input.slugRules),
  ]
}

function destinationProblems(input: ShortenRuleInput): string[] {
  if (!input.advanced) {
    const url = input.url.trim()
    if (/\s/.test(url)) return ['Destination URLs cannot contain spaces.']
    return isValidUrl(url)
      ? []
      : ['Enter a valid http or https destination URL.']
  }
  if (input.mode === 'ip') {
    const checked = validateIpRules(
      input.rules.map((rule) => ({
        cidr: rule.cidr,
        url: rule.url,
        enabled: rule.enabled,
      })),
      input.fallback,
    )
    return checked.ok ? [] : checked.errors
  }
  const checked = validateSplit(
    input.destinations.map((destination) => ({
      url: destination.url,
      weight: destination.weight,
      enabled: destination.enabled,
    })),
    input.fallback,
  )
  return checked.ok ? [] : checked.errors
}

// Hints appear only after the visitor has typed a URL or range, so an empty
// form does not open with an error.
export function hasTypedInput(input: ShortenRuleInput): boolean {
  if (input.slug.trim() !== '') return true
  if (!input.advanced) return input.url.trim() !== ''
  return (
    input.fallback.trim() !== '' ||
    input.destinations.some((destination) => destination.url.trim() !== '') ||
    input.rules.some(
      (rule) => rule.cidr.trim() !== '' || rule.url.trim() !== '',
    )
  )
}
