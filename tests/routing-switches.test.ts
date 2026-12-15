import { describe, expect, it, vi } from 'vitest'
import {
  createRoutingSwitches,
  switchIsForcedToFallback,
  switchProviderFlag,
} from '../src/lib/features/routing-switches/service/switches.ts'
import type { FlagshipBinding, WorkerEnv } from '../src/lib/shared/types.ts'

function binding(details: unknown) {
  return { getObjectDetails: vi.fn().mockResolvedValue(details) }
}

function envWith(flags: unknown): WorkerEnv {
  return { FLAGS: flags as FlagshipBinding }
}

describe('switch flag body', () => {
  it('serves normal routing by default and the fallback variant when enabled', () => {
    const body = switchProviderFlag('ab', true)
    expect(body).toMatchObject({
      key: 'shorten-ab-fallback',
      enabled: true,
      default_variation: 'normal',
      variations: {
        normal: { forceFallback: false },
        fallback: { forceFallback: true },
      },
      rules: [{ priority: 1, conditions: [], serve_variation: 'fallback' }],
    })
  })

  it('is enabled only while the switch is forced to fallback', () => {
    expect(switchProviderFlag('ip', false).enabled).toBe(false)
    expect(
      switchIsForcedToFallback(
        [{ key: 'shorten-ip-fallback', enabled: true }],
        'ip',
      ),
    ).toBe(true)
    expect(
      switchIsForcedToFallback(
        [{ key: 'shorten-ip-fallback', enabled: false }],
        'ip',
      ),
    ).toBe(false)
    expect(switchIsForcedToFallback([], 'ab')).toBe(false)
  })
})

describe('runtime switch check', () => {
  it('keeps routing as configured without a Flagship binding', async () => {
    const switches = createRoutingSwitches({ env: {} })
    expect(await switches.isOn('ab')).toBe(true)
    expect(await switches.isOn('ip')).toBe(true)
  })

  it('routes to fallback when the switch serves the fallback variant', async () => {
    const flags = binding({
      value: { forceFallback: true },
      reason: 'TARGETING_MATCH',
    })
    const switches = createRoutingSwitches({ env: envWith(flags) })
    expect(await switches.isOn('ab')).toBe(false)
    expect(flags.getObjectDetails).toHaveBeenCalledWith('shorten-ab-fallback', {
      forceFallback: false,
    })
  })

  it('keeps routing when the switch serves the normal variant', async () => {
    const switches = createRoutingSwitches({
      env: envWith(
        binding({ value: { forceFallback: false }, reason: 'DISABLED' }),
      ),
    })
    expect(await switches.isOn('ip')).toBe(true)
  })

  it('keeps routing when evaluation fails or times out', async () => {
    const failing = createRoutingSwitches({
      env: envWith({
        getObjectDetails: vi.fn().mockRejectedValue(new Error('boom')),
      }),
    })
    expect(await failing.isOn('ab')).toBe(true)

    const hanging = createRoutingSwitches({
      env: envWith({ getObjectDetails: () => new Promise(() => {}) }),
      timeoutMs: 5,
    })
    expect(await hanging.isOn('ip')).toBe(true)
  })
})
