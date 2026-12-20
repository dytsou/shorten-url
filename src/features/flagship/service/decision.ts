import { z } from 'zod'
import { isSafeDestination } from '../../../shared/safety.ts'
import type { FlagshipDetails } from '../../../shared/types.ts'
import { normalizeCountry, SHORTENING_FLAG_KEY } from '../domain/index.ts'

export interface FlagDecision {
  outcome: 'matched' | 'unmatched' | 'failed'
  country: string | null
  fallbackReason?: string
  variant?: string
  destination?: string
  flagKey?: string
  version?: string
  durationMs: number
}

export const SUPPORTED_PROVIDER_REASONS: ReadonlySet<unknown> = new Set([
  'TARGETING_MATCH',
  'SPLIT',
  'DEFAULT',
  'DISABLED',
])

export const DEFAULT_PROVIDER_REASONS: ReadonlySet<unknown> = new Set([
  'DEFAULT',
  'DISABLED',
])

export function failedProviderDecision(
  country: string | null,
  fallbackReason: string,
  durationMs: number,
): FlagDecision {
  return { outcome: 'failed', country, fallbackReason, durationMs }
}

export function unmatchedProviderDecision(
  country: string | null,
  fallbackReason: string,
  durationMs: number,
): FlagDecision {
  return { outcome: 'unmatched', country, fallbackReason, durationMs }
}

export function hasValidProviderDestination(details: FlagshipDetails): boolean {
  const destination = details.value?.url
  return Boolean(
    destination &&
      isSafeDestination(destination) &&
      z.string().safeParse(details.variant).success,
  )
}

export function matchedProviderDecision(
  details: FlagshipDetails,
  country: string | null,
  durationMs: number,
): FlagDecision {
  return {
    outcome: 'matched',
    country,
    variant: details.variant as string,
    destination: details.value?.url as string,
    flagKey: (details.flagKey as string | undefined) || SHORTENING_FLAG_KEY,
    ...(details.version ? { version: details.version as string } : {}),
    durationMs,
  }
}

export function defaultFallbackReason(
  reason: unknown,
  country: string | null,
): string {
  if (reason === 'DISABLED') return 'disabled_default_missing'
  if (country) return 'no_match'
  return 'missing_country'
}

export function runtimeDecision(
  details: FlagshipDetails | null | undefined,
  country: unknown,
  durationMs: number,
): FlagDecision {
  const normalizedCountry = normalizeCountry(country)
  if (!details || typeof details !== 'object') {
    return failedProviderDecision(
      normalizedCountry,
      'malformed_provider_response',
      durationMs,
    )
  }
  if (details.errorCode) {
    return failedProviderDecision(
      normalizedCountry,
      'provider_error',
      durationMs,
    )
  }
  const reason = details.reason
  if (!SUPPORTED_PROVIDER_REASONS.has(reason)) {
    return failedProviderDecision(
      normalizedCountry,
      'malformed_provider_response',
      durationMs,
    )
  }
  if (DEFAULT_PROVIDER_REASONS.has(reason)) {
    if (hasValidProviderDestination(details)) {
      return matchedProviderDecision(details, normalizedCountry, durationMs)
    }
    return unmatchedProviderDecision(
      normalizedCountry,
      defaultFallbackReason(reason, normalizedCountry),
      durationMs,
    )
  }
  if (!hasValidProviderDestination(details)) {
    return unmatchedProviderDecision(
      normalizedCountry,
      'invalid_provider_value',
      durationMs,
    )
  }
  return matchedProviderDecision(details, normalizedCountry, durationMs)
}
