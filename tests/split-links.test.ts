import { describe, expect, it } from 'vitest'
import {
  encodeRulesValue,
  encodeSplitValue,
  ipMatches,
  matchIpRule,
  parseLinkValue,
  pickVariant,
  type SplitLink,
  splitBuckets,
  validateIpRules,
  validateSplit,
  validateVariants,
} from '../src/lib/features/links/domain/index.ts'

describe('link values', () => {
  it('reads plain URLs as single destinations', () => {
    expect(parseLinkValue('https://a.example/')).toEqual({
      type: 'single',
      url: 'https://a.example/',
      enabled: true,
    })
  })

  it('round-trips A/B and IP-rule values', () => {
    const split = encodeSplitValue([
      { url: 'https://a.example/', weight: 50, enabled: true },
      { url: 'https://b.example/', weight: 50, enabled: true },
    ])
    expect(parseLinkValue(split).type).toBe('split')
    const rules = encodeRulesValue(
      [{ cidr: '203.0.113.0/24', url: 'https://vip.example/', enabled: true }],
      'https://a.example/',
    )
    expect(parseLinkValue(rules)).toMatchObject({
      type: 'rules',
      fallback: 'https://a.example/',
    })
  })

  it('keeps the fallback on a split even when only one destination is listed', () => {
    const value = encodeSplitValue(
      [{ url: 'https://a.example/', weight: 50, enabled: true }],
      true,
      'https://b.example/',
    )
    expect(parseLinkValue(value)).toMatchObject({
      type: 'split',
      fallback: 'https://b.example/',
    })
  })

  it('reads turned-off destinations and rules as disabled', () => {
    const split = encodeSplitValue([
      { url: 'https://a.example/', weight: 50, enabled: true },
      { url: 'https://b.example/', weight: 50, enabled: false },
    ])
    expect(
      (parseLinkValue(split) as SplitLink).variants.map(
        (variant) => variant.enabled,
      ),
    ).toEqual([true, false])
  })

  it('treats malformed JSON as a plain value', () => {
    expect(parseLinkValue('{not json')).toEqual({
      type: 'single',
      url: '{not json',
      enabled: true,
    })
  })
})

describe('IP matching', () => {
  it.each([
    ['203.0.113.7', '203.0.113.0/24', true],
    ['203.0.114.7', '203.0.113.0/24', false],
    ['198.51.100.9', '198.51.100.9', true],
    ['198.51.100.10', '198.51.100.9', false],
    ['2001:db8::1', '2001:db8::/32', true],
    ['2001:db9::1', '2001:db8::/32', false],
    ['2001:db8::1', '203.0.113.0/24', false],
    ['203.0.113.7', '0.0.0.0/0', true],
    ['', '203.0.113.0/24', false],
  ])('%s in %s -> %s', (ip, cidr, expected) => {
    expect(ipMatches(ip, cidr)).toBe(expected)
  })

  it('uses the first enabled matching rule and falls back otherwise', () => {
    const rules = [
      { cidr: '203.0.113.0/24', url: 'https://vip.example/', enabled: false },
      { cidr: '203.0.113.0/24', url: 'https://second.example/', enabled: true },
      { cidr: '203.0.0.0/16', url: 'https://broad.example/', enabled: true },
    ]
    expect(matchIpRule(rules, 'https://default.example/', '203.0.113.7')).toBe(
      'https://second.example/',
    )
    expect(matchIpRule(rules, 'https://default.example/', '203.0.9.9')).toBe(
      'https://broad.example/',
    )
    expect(matchIpRule(rules, 'https://default.example/', '198.51.100.1')).toBe(
      'https://default.example/',
    )
  })
})

describe('validation', () => {
  it('rejects bad weights and empty destinations', () => {
    const result = validateVariants([
      { url: 'https://a.example/', weight: '0' },
      { url: '', weight: '50' },
    ])
    expect(result).toMatchObject({
      ok: false,
      errors: expect.arrayContaining([
        'Weights must be whole numbers from 1 to 100.',
        'Each destination needs a URL.',
      ]),
    })
  })

  it('accepts valid A/B destinations', () => {
    const result = validateVariants([
      { url: 'https://a.example/', weight: '50' },
      { url: 'https://b.example/', weight: '50' },
    ])
    expect(result).toEqual({
      ok: true,
      variants: [
        { url: 'https://a.example/', weight: 50, enabled: true },
        { url: 'https://b.example/', weight: 50, enabled: true },
      ],
    })
  })

  it('rejects enabled weights that add up to more than 100', () => {
    const result = validateVariants([
      { url: 'https://a.example/', weight: '60' },
      { url: 'https://b.example/', weight: '50' },
    ])
    expect(result.ok).toBe(false)
    expect(result).toMatchObject({
      errors: [expect.stringContaining('add up to 110')],
    })
  })

  it('does not count turned-off destinations toward the 100 total', () => {
    const result = validateVariants([
      { url: 'https://a.example/', weight: '60', enabled: false },
      { url: 'https://b.example/', weight: '50' },
    ])
    expect(result.ok).toBe(true)
  })

  it('always requires a fallback, even when the weights total 100', () => {
    expect(
      validateSplit([{ url: 'https://a.example/', weight: '50' }], '').ok,
    ).toBe(false)
    expect(
      validateSplit([{ url: 'https://a.example/', weight: '100' }], '').ok,
    ).toBe(false)
    expect(
      validateSplit(
        [{ url: 'https://a.example/', weight: '50' }],
        'https://b.example/',
      ),
    ).toEqual({
      ok: true,
      variants: [{ url: 'https://a.example/', weight: 50, enabled: true }],
      fallback: 'https://b.example/',
    })
  })

  it('gives the fallback the weight the enabled destinations leave unused', () => {
    expect(
      splitBuckets(
        [
          { url: 'https://a.example/', weight: 50, enabled: true },
          { url: 'https://b.example/', weight: 30, enabled: false },
        ],
        'https://fallback.example/',
      ),
    ).toEqual([
      { url: 'https://a.example/', weight: 50, enabled: true },
      { url: 'https://fallback.example/', weight: 50 },
    ])
  })

  it('rejects invalid IP ranges and requires a default', () => {
    const result = validateIpRules(
      [{ cidr: '999.1.1.1', url: 'https://vip.example/' }],
      '',
    )
    expect(result).toMatchObject({
      ok: false,
      errors: expect.arrayContaining([
        'Invalid IP address or range: 999.1.1.1',
        'Set a default destination for visitors who match no rule.',
      ]),
    })
  })
})

describe('A/B selection', () => {
  const variants = [
    { url: 'https://a.example/', weight: 50 },
    { url: 'https://b.example/', weight: 50 },
  ]

  it('keeps one visitor on the same destination', async () => {
    const first = await pickVariant(variants, 'launch', 'visitor-1')
    for (let index = 0; index < 5; index += 1) {
      expect(await pickVariant(variants, 'launch', 'visitor-1')).toBe(first)
    }
  })

  it('splits visitors close to the configured weights', async () => {
    const counts = { a: 0, b: 0 }
    for (let index = 0; index < 10000; index += 1) {
      const url = await pickVariant(variants, 'launch', `visitor-${index}`)
      if (url === 'https://a.example/') counts.a += 1
      else counts.b += 1
    }
    expect(Math.abs(counts.a / 10000 - 0.5)).toBeLessThan(0.03)
  })

  it('never picks a destination with zero weight', async () => {
    const weighted = [
      { url: 'https://a.example/', weight: 1 },
      { url: 'https://b.example/', weight: 99 },
    ]
    let aCount = 0
    for (let index = 0; index < 2000; index += 1) {
      if (
        (await pickVariant(weighted, 'k', `v-${index}`)) ===
        'https://a.example/'
      )
        aCount += 1
    }
    expect(aCount / 2000).toBeLessThan(0.05)
  })
})
