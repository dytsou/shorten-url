import {
  validateIpRules,
  validateSplit,
} from '../../../src/lib/shared/link/validation.ts'
import { isValidUrl } from '../../../src/lib/shared/validate.ts'
import type { IpRuleInput, SplitDestinationInput } from '../api/index.ts'

export interface ShortenRuleInput {
  advanced: boolean
  mode: 'ab' | 'ip'
  url: string
  destinations: SplitDestinationInput[]
  rules: IpRuleInput[]
  fallback: string
}

// Same checks the Worker runs on POST /, so the button and the server agree.
export function shortenProblems(input: ShortenRuleInput): string[] {
  if (!input.advanced) {
    return isValidUrl(input.url.trim())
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
  if (!input.advanced) return input.url.trim() !== ''
  return (
    input.fallback.trim() !== '' ||
    input.destinations.some((destination) => destination.url.trim() !== '') ||
    input.rules.some(
      (rule) => rule.cidr.trim() !== '' || rule.url.trim() !== '',
    )
  )
}
