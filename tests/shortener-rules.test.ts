import { describe, expect, it } from 'vitest'
import {
  hasTypedInput,
  type ShortenRuleInput,
  shortenProblems,
} from '../frontend/src/lib/shortener-rules.ts'

const base: ShortenRuleInput = {
  advanced: false,
  mode: 'ab',
  url: '',
  destinations: [],
  rules: [],
  fallback: '',
}

const ab = (
  destinations: ShortenRuleInput['destinations'],
  fallback = 'https://c.example/',
): ShortenRuleInput => ({
  ...base,
  advanced: true,
  mode: 'ab',
  destinations,
  fallback,
})

const ip = (
  rules: ShortenRuleInput['rules'],
  fallback = 'https://default.example/',
): ShortenRuleInput => ({
  ...base,
  advanced: true,
  mode: 'ip',
  rules,
  fallback,
})

const dest = (url: string, weight = '50', enabled = true) => ({
  url,
  weight,
  enabled,
})
const rule = (cidr: string, url: string, enabled = true) => ({
  cidr,
  url,
  enabled,
})

describe('single destination URL', () => {
  it('accepts an http or https URL', () => {
    expect(shortenProblems({ ...base, url: 'https://example.com/a' })).toEqual(
      [],
    )
  })

  it('rejects an empty or non-web URL', () => {
    expect(shortenProblems({ ...base, url: '' })).not.toEqual([])
    expect(shortenProblems({ ...base, url: 'ftp://example.com/' })).not.toEqual(
      [],
    )
    expect(
      shortenProblems({ ...base, url: 'javascript:alert(1)' }),
    ).not.toEqual([])
  })
})

describe('A/B destinations', () => {
  it('accepts valid destinations, weights, and a fallback', () => {
    expect(
      shortenProblems(
        ab([
          dest('https://a.example/', '60'),
          dest('https://b.example/', '40'),
        ]),
      ),
    ).toEqual([])
  })

  it('rejects a destination URL that is not valid', () => {
    expect(shortenProblems(ab([dest('not a url')]))).toEqual(
      expect.arrayContaining([
        expect.stringContaining('Invalid destination URL'),
      ]),
    )
  })

  it('rejects a weight outside 1 to 100', () => {
    expect(shortenProblems(ab([dest('https://a.example/', '0')]))).not.toEqual(
      [],
    )
    expect(
      shortenProblems(ab([dest('https://a.example/', '101')])),
    ).not.toEqual([])
  })

  it('rejects enabled weights above 100% and names the total', () => {
    expect(
      shortenProblems(
        ab([
          dest('https://a.example/', '60'),
          dest('https://b.example/', '50'),
        ]),
      ),
    ).toEqual([expect.stringContaining('add up to 110')])
  })

  it('still checks a turned-off destination', () => {
    expect(
      shortenProblems(
        ab([dest('https://a.example/'), dest('nope', '20', false)]),
      ),
    ).not.toEqual([])
  })

  it('needs at least one destination and a fallback', () => {
    expect(shortenProblems(ab([]))).toEqual([
      expect.stringContaining('Add at least one destination'),
    ])
    expect(shortenProblems(ab([dest('https://a.example/')], ''))).toEqual([
      expect.stringContaining('fallback'),
    ])
  })
})

describe('IP rules', () => {
  it('accepts IPv4 and IPv6 ranges with a default', () => {
    expect(
      shortenProblems(
        ip([
          rule('203.0.113.0/24', 'https://vip.example/'),
          rule('2001:db8::/32', 'https://v6.example/'),
        ]),
      ),
    ).toEqual([])
  })

  it('rejects an address or range that is not valid', () => {
    expect(
      shortenProblems(ip([rule('999.0.0.0/8', 'https://vip.example/')])),
    ).toEqual(
      expect.arrayContaining([
        expect.stringContaining('Invalid IP address or range'),
      ]),
    )
  })

  it('rejects a rule with a range but no destination, or the reverse', () => {
    expect(shortenProblems(ip([rule('203.0.113.0/24', '')]))).not.toEqual([])
    expect(shortenProblems(ip([rule('', 'https://vip.example/')]))).not.toEqual(
      [],
    )
  })

  it('rejects a rule whose destination is not valid', () => {
    expect(shortenProblems(ip([rule('203.0.113.0/24', 'nope')]))).not.toEqual(
      [],
    )
  })

  it('still checks a turned-off rule', () => {
    expect(
      shortenProblems(
        ip([
          rule('203.0.113.0/24', 'https://vip.example/'),
          rule('bad', 'https://x.example/', false),
        ]),
      ),
    ).not.toEqual([])
  })

  it('needs at least one rule and a default destination', () => {
    expect(shortenProblems(ip([]))).toEqual([
      expect.stringContaining('Add at least one IP rule'),
    ])
    expect(
      shortenProblems(ip([rule('203.0.113.0/24', 'https://vip.example/')], '')),
    ).not.toEqual([])
  })
})

describe('when to show a hint', () => {
  it('stays quiet until a URL or range is typed', () => {
    expect(hasTypedInput({ ...base })).toBe(false)
    expect(hasTypedInput(ab([dest('', '50')], ''))).toBe(false)
    expect(hasTypedInput(ab([dest('https://a.example/')]))).toBe(true)
    expect(hasTypedInput(ip([rule('203.0.113.0/24', '')]))).toBe(true)
  })
})
