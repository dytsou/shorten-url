// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  AdminApiError,
  fetchLinksPage,
  pageUrl,
  prefetchLinksPage,
} from './admin.ts'

describe('pageUrl', () => {
  it('builds an action URL under the page path with the query re-encoded', () => {
    expect(pageUrl('/shorten/links', 'api', '?cursor=20&q=a b')).toBe(
      '/shorten/links/api?cursor=20&q=a+b',
    )
  })

  it.each([
    ['a protocol-relative URL', '//evil.example'],
    ['an absolute URL on another origin', 'https://evil.example'],
    ['a path that climbs out of the page', '/shorten/../admin'],
    ['an encoded path that climbs out of the page', '/shorten/%2e%2e/admin'],
    ['a page path that carries a query', '/shorten?x'],
  ])('refuses %s', (_name, page) => {
    expect(() => pageUrl(page, 'api')).toThrow(AdminApiError)
  })
})

describe('admin API requests', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('requests the links API on this origin with the page query', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          rows: [],
          pageNumber: 1,
          previousQuery: null,
          nextQuery: null,
        }),
        { headers: { 'content-type': 'application/json' } },
      ),
    )
    vi.stubGlobal('fetch', fetchMock)

    await fetchLinksPage('/shorten/links', '?cursor=20')

    expect(fetchMock).toHaveBeenCalledWith(
      new URL('/shorten/links/api?cursor=20', window.location.origin).href,
      expect.objectContaining({ credentials: 'same-origin' }),
    )
  })

  it('does not fetch a links page outside this origin', async () => {
    const fetchMock = vi.fn()
    vi.stubGlobal('fetch', fetchMock)

    await expect(fetchLinksPage('//evil.example', '')).rejects.toBeInstanceOf(
      AdminApiError,
    )
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('does not prefetch a page outside this origin', () => {
    const fetchMock = vi.fn()
    vi.stubGlobal('fetch', fetchMock)

    expect(() => prefetchLinksPage('https://evil.example', '')).toThrow(
      AdminApiError,
    )
    expect(fetchMock).not.toHaveBeenCalled()
  })
})
