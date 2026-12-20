import { describe, expect, it } from 'vitest'
import { describeLink } from '../frontend/src/lib/links-view.ts'
import { positionForm } from '../frontend/src/lib/position.ts'
import { homeBase, pathUnder, resolveRoute } from '../frontend/src/lib/route.ts'
import { encodeRulesValue, encodeSplitValue } from '../src/shared/link/index.ts'

describe('frontend routes', () => {
  it('reads the page from the end of the path', () => {
    expect(resolveRoute('/')).toEqual({ name: 'shorten' })
    expect(resolveRoute('/shorten')).toEqual({ name: 'shorten' })
    expect(resolveRoute('/shorten/links')).toEqual({
      name: 'links',
      page: '/shorten/links',
    })
    expect(resolveRoute('/links/')).toEqual({ name: 'links', page: '/links' })
    expect(resolveRoute('/shorten/flagship/')).toEqual({
      name: 'flagship',
      page: '/shorten/flagship',
    })
    expect(resolveRoute('/auth')).toEqual({ name: 'login' })
  })

  it('finds the home path that an admin page belongs to', () => {
    expect(homeBase('/shorten/links')).toBe('/shorten')
    expect(homeBase('/links')).toBe('/')
    expect(homeBase('/shorten/flagship')).toBe('/shorten')
    expect(homeBase('/auth')).toBe('/')
    expect(homeBase('/')).toBe('/')
    expect(homeBase('/shorten')).toBe('/shorten')
  })

  it('builds the path of an admin page under the home path', () => {
    expect(pathUnder('/', 'links')).toBe('/links')
    expect(pathUnder('/shorten', 'links')).toBe('/shorten/links')
  })
})

describe('destination description', () => {
  it('describes a single destination without a tag', () => {
    const view = describeLink('https://a.example/')
    expect(view).toEqual({
      enabled: true,
      tag: null,
      lines: [{ kind: 'url', url: 'https://a.example/' }],
    })
  })

  it('describes an A/B split with its weights and the fallback share', () => {
    const view = describeLink(
      encodeSplitValue(
        [
          { url: 'https://a.example/', weight: 60, enabled: true },
          { url: 'https://b.example/', weight: 20, enabled: false },
        ],
        true,
        'https://c.example/',
      ),
    )
    expect(view.tag).toBe('A/B split')
    expect(view.lines).toEqual([
      { kind: 'variant', url: 'https://a.example/', weight: 60, enabled: true },
      {
        kind: 'variant',
        url: 'https://b.example/',
        weight: 20,
        enabled: false,
      },
      { kind: 'fallback', url: 'https://c.example/', rest: '40% rest' },
    ])
  })

  it('describes IP rules with the default destination and a disabled link', () => {
    const view = describeLink(
      encodeRulesValue(
        [
          {
            cidr: '203.0.113.0/24',
            url: 'https://vip.example/',
            enabled: true,
          },
        ],
        'https://default.example/',
        false,
      ),
    )
    expect(view.enabled).toBe(false)
    expect(view.tag).toBe('IP rules')
    expect(view.lines).toEqual([
      {
        kind: 'rule',
        cidr: '203.0.113.0/24',
        url: 'https://vip.example/',
        enabled: true,
      },
      { kind: 'default', url: 'https://default.example/' },
    ])
  })
})

describe('list position fields', () => {
  it('sends the search and the page trail with a key action', () => {
    const fields = positionForm('promo', '?q=pro&cursor=20&back=&back=x')
    expect(fields.get('key')).toBe('promo')
    expect(fields.get('q')).toBe('pro')
    expect(fields.get('cursor')).toBe('20')
    expect(fields.getAll('back')).toEqual(['', 'x'])
  })

  it('omits the empty parts of the position', () => {
    const fields = positionForm('promo', '')
    expect(fields.get('q')).toBeNull()
    expect(fields.get('cursor')).toBeNull()
    expect(fields.getAll('back')).toEqual([])
  })
})
