import { describe, expect, it, vi } from 'vitest'
import {
  evaluateFlagDefinition,
  type FlagDefinition,
  type FlagValidation,
  fromProviderFlag,
  normalizeCountry,
  toProviderFlag,
  validateFlagDefinition,
} from '../src/lib/features/flagship/domain/index.ts'
import {
  createFlagshipAdapter,
  runtimeDecision,
} from '../src/lib/features/flagship/service/index.ts'
import type {
  FlagshipBinding,
  FlagshipDetails,
  WorkerEnv,
} from '../src/lib/shared/types.ts'

const definition = {
  key: 'shorten-routing',
  enabled: true,
  defaultVariant: 'control',
  variants: [
    { key: 'control', value: { url: 'https://short.example/control' } },
    { key: 'sg', value: { url: 'https://short.example/sg' } },
  ],
  rules: [{ priority: 1, countries: ['sg'], variant: 'sg' }],
}
const rawDefinition = definition as unknown as FlagDefinition

function valid(result: FlagValidation): FlagDefinition {
  if (!result.ok) throw new Error(result.errors.join('; '))
  return result.value
}

function envWith(binding: unknown): WorkerEnv {
  return { FLAGS: binding as FlagshipBinding }
}

describe('feature toggle definitions', () => {
  it('normalizes country codes and evaluates ordered rules', () => {
    expect(normalizeCountry(' sg ')).toBe('SG')
    expect(evaluateFlagDefinition(rawDefinition, 'SG')).toMatchObject({
      outcome: 'matched',
      variant: 'sg',
      destination: 'https://short.example/sg',
    })
    expect(evaluateFlagDefinition(rawDefinition, 'US')).toMatchObject({
      outcome: 'unmatched',
      fallbackReason: 'no_match',
    })
    expect(
      evaluateFlagDefinition(rawDefinition, undefined).fallbackReason,
    ).toBe('missing_country')
  })

  it('rejects duplicate rules and unsafe variant destinations', () => {
    expect(
      validateFlagDefinition({
        ...definition,
        rules: [
          ...definition.rules,
          { priority: 1, countries: ['US'], variant: 'control' },
        ],
      }).ok,
    ).toBe(false)
    expect(
      validateFlagDefinition({
        ...definition,
        variants: [{ key: 'control', value: { url: 'javascript:alert(1)' } }],
      }).ok,
    ).toBe(false)
    expect(
      validateFlagDefinition({ ...definition, rules: 'not-an-array' }).ok,
    ).toBe(false)
  })

  it('round-trips the provider definition without exposing extra fields', () => {
    const provider = toProviderFlag(definition)
    expect(provider).toMatchObject({
      key: 'shorten-routing',
      type: 'json',
      variations: { sg: { url: 'https://short.example/sg' } },
    })
    expect(
      fromProviderFlag({ ...provider, updated_by: 'operator@example.com' }),
    ).toEqual(
      expect.objectContaining({ key: 'shorten-routing', enabled: true }),
    )
  })

  it('converts country and global percentage rollouts to Flagship rules', () => {
    const canaryDefinition = {
      ...definition,
      rules: [
        {
          priority: 1,
          countries: ['SG'],
          variant: 'sg',
          rolloutPercentage: 12.5,
        },
        { priority: 2, countries: [], variant: 'sg', rolloutPercentage: 5 },
      ],
    }
    const provider = toProviderFlag(canaryDefinition) as { rules: unknown[] }

    expect(provider.rules).toEqual([
      {
        priority: 1,
        conditions: [{ attribute: 'country', operator: 'in', value: ['SG'] }],
        rollout: { percentage: 12.5, attribute: 'targetingKey' },
        serve_variation: 'sg',
      },
      {
        priority: 2,
        conditions: [],
        rollout: { percentage: 5, attribute: 'targetingKey' },
        serve_variation: 'sg',
      },
    ])
    expect(fromProviderFlag(provider)?.rules).toEqual(
      valid(validateFlagDefinition(canaryDefinition)).rules,
    )
  })

  it('validates, evaluates, and round-trips context conditions', () => {
    const contextualDefinition = {
      ...definition,
      rules: [
        {
          priority: 1,
          conditions: [
            { attribute: 'country', operator: 'in', value: ['US', 'CA'] },
            { attribute: 'regionCode', operator: 'equals', value: 'CA' },
            {
              attribute: 'utmSource',
              operator: 'starts_with',
              value: 'spring',
            },
          ],
          variant: 'sg',
        },
      ],
    }
    const validated = valid(validateFlagDefinition(contextualDefinition))
    expect(
      evaluateFlagDefinition(validated, {
        country: 'CA',
        regionCode: 'CA',
        utmSource: 'spring-launch',
      }),
    ).toMatchObject({ outcome: 'matched', variant: 'sg' })
    expect(
      evaluateFlagDefinition(validated, {
        country: 'CA',
        regionCode: 'CA',
      }).fallbackReason,
    ).toBe('no_match')

    const provider = toProviderFlag(contextualDefinition) as {
      rules: Array<{ conditions: unknown }>
    }
    expect(provider.rules[0]?.conditions).toEqual(
      contextualDefinition.rules[0]?.conditions,
    )
    expect(fromProviderFlag(provider)?.rules).toEqual(
      contextualDefinition.rules,
    )
  })

  it('treats absent context attributes as non-matches, including negative operators', () => {
    const contextualDefinition = {
      ...definition,
      rules: [
        {
          priority: 1,
          conditions: [
            { attribute: 'language', operator: 'not_equals', value: 'fr' },
          ],
          variant: 'sg',
        },
      ],
    }
    const validated = valid(validateFlagDefinition(contextualDefinition))

    expect(evaluateFlagDefinition(validated, {}).fallbackReason).toBe(
      'missing_country',
    )
    expect(
      evaluateFlagDefinition(validated, { country: 'US', language: 'en' }),
    ).toMatchObject({
      outcome: 'matched',
      variant: 'sg',
    })
  })

  it('rejects targeting attributes and operators the Worker cannot provide', () => {
    expect(
      validateFlagDefinition({
        ...definition,
        rules: [
          {
            priority: 1,
            conditions: [
              { attribute: 'postalCode', operator: 'equals', value: '78701' },
            ],
            variant: 'sg',
          },
        ],
      }).ok,
    ).toBe(false)
    expect(
      validateFlagDefinition({
        ...definition,
        rules: [
          {
            priority: 1,
            conditions: [
              { attribute: 'country', operator: 'matches_regex', value: '.*' },
            ],
            variant: 'sg',
          },
        ],
      }).ok,
    ).toBe(false)
  })

  it('rejects invalid rollout percentages and allows an all-visitors segment', () => {
    expect(
      validateFlagDefinition({
        ...definition,
        rules: [
          {
            priority: 1,
            countries: [],
            variant: 'sg',
            rolloutPercentage: 100.001,
          },
        ],
      }).ok,
    ).toBe(false)
    expect(
      validateFlagDefinition({
        ...definition,
        rules: [{ priority: 1, countries: [], variant: 'sg' }],
      }).ok,
    ).toBe(true)
  })
})

describe('Flagship adapter', () => {
  it('returns a matched decision from the official binding details method', async () => {
    const binding = {
      getObjectDetails: vi.fn().mockResolvedValue({
        flagKey: 'shorten-routing',
        value: { url: 'https://short.example/sg' },
        variant: 'sg',
        reason: 'TARGETING_MATCH',
      }),
    }
    const adapter = createFlagshipAdapter(envWith(binding), { now: () => 100 })
    expect(await adapter.evaluate('sg')).toMatchObject({
      outcome: 'matched',
      country: 'SG',
      variant: 'sg',
      destination: 'https://short.example/sg',
    })
    expect(binding.getObjectDetails).toHaveBeenCalledWith(
      'shorten-routing',
      { url: null },
      { country: 'SG' },
    )
  })

  it('passes a sticky targeting key and allows global canaries without country data', async () => {
    const binding = {
      getObjectDetails: vi.fn().mockResolvedValue({
        value: { url: 'https://short.example/canary' },
        variant: 'canary',
        reason: 'SPLIT',
      }),
    }
    const adapter = createFlagshipAdapter(envWith(binding), { now: () => 100 })
    const result = await adapter.evaluate(undefined, {
      targetingKey: 'visitor-key-1234567890',
    })

    expect(result).toMatchObject({
      outcome: 'matched',
      country: null,
      variant: 'canary',
      destination: 'https://short.example/canary',
    })
    expect(binding.getObjectDetails).toHaveBeenCalledWith(
      'shorten-routing',
      { url: null },
      { targetingKey: 'visitor-key-1234567890' },
    )
  })

  it('passes only supported evaluation context fields to Flagship', async () => {
    const binding = {
      getObjectDetails: vi.fn().mockResolvedValue({
        value: { url: 'https://short.example/region' },
        variant: 'sg',
        reason: 'TARGETING_MATCH',
      }),
    }
    const adapter = createFlagshipAdapter(envWith(binding), { now: () => 100 })

    await adapter.evaluate('us', {
      targetingKey: 'visitor-key-1234567890',
      context: {
        regionCode: 'TX',
        utmSource: 'newsletter',
        postalCode: '78701',
      },
    })

    expect(binding.getObjectDetails).toHaveBeenCalledWith(
      'shorten-routing',
      { url: null },
      {
        country: 'US',
        targetingKey: 'visitor-key-1234567890',
        regionCode: 'TX',
        utmSource: 'newsletter',
      },
    )
  })

  it.each([
    ['missing binding', null, 'failed', 'malformed_provider_response'],
    [
      'provider error',
      { errorCode: 'GENERAL', value: { url: null }, reason: 'DEFAULT' },
      'failed',
      'provider_error',
    ],
    [
      'default value',
      { value: { url: null }, reason: 'DEFAULT' },
      'unmatched',
      'no_match',
    ],
    [
      'malformed details',
      { value: { url: null } },
      'failed',
      'malformed_provider_response',
    ],
  ])('%s safely falls back', (_name, details, outcome, fallbackReason) => {
    expect(
      runtimeDecision(details as FlagshipDetails | null, 'US', 5),
    ).toMatchObject({
      outcome,
      fallbackReason,
    })
  })

  it('routes the default variation as the canary control population', () => {
    expect(
      runtimeDecision(
        {
          value: { url: 'https://short.example/control' },
          variant: 'control',
          reason: 'DEFAULT',
        },
        undefined,
        5,
      ),
    ).toMatchObject({
      outcome: 'matched',
      country: null,
      variant: 'control',
      destination: 'https://short.example/control',
    })
  })

  it('serves the default variant when the Flagship flag is disabled', () => {
    expect(
      runtimeDecision(
        {
          value: { url: 'https://short.example/control' },
          variant: 'control',
          reason: 'DISABLED',
        },
        undefined,
        5,
      ),
    ).toMatchObject({
      outcome: 'matched',
      variant: 'control',
      destination: 'https://short.example/control',
    })
  })

  it('bounds a provider that does not resolve', async () => {
    const adapter = createFlagshipAdapter(
      envWith({ getObjectDetails: () => new Promise(() => {}) }),
      { evaluationTimeoutMs: 5 },
    )
    await expect(adapter.evaluate('US')).resolves.toMatchObject({
      outcome: 'failed',
      fallbackReason: 'timeout',
    })
  })

  it('does not log provider exception text', async () => {
    const secret = 'provider-token-should-not-be-logged'
    const error = vi.spyOn(console, 'log').mockImplementation(() => {})
    const adapter = createFlagshipAdapter(
      envWith({
        getObjectDetails: vi.fn().mockRejectedValue(new Error(secret)),
      }),
    )

    await expect(adapter.evaluate('US')).resolves.toMatchObject({
      outcome: 'failed',
      fallbackReason: 'provider_error',
    })
    expect(error).toHaveBeenCalledWith(
      expect.objectContaining({
        level: 'warn',
        event: 'flagship.evaluate_failed',
        fallback_reason: 'provider_error',
      }),
    )
    expect(JSON.stringify(error.mock.calls)).not.toContain(secret)
    error.mockRestore()
  })
})
