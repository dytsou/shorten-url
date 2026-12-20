import { describe, expect, it } from 'vitest'
import {
  createFrontendConfig,
  flagshipPageHref,
  linksPageHref,
  normalizePath,
  shortenUrl,
  workerUrl,
} from '../frontend/src/api/index.ts'

function response(body: unknown, status = 200) {
  return {
    ok: status >= 200 && status < 300,
    status,
    text: async () => JSON.stringify(body),
  }
}

function documentWithMeta(values: Record<string, string>) {
  return {
    querySelector(selector: string) {
      const name = selector.match(/meta\[name="([^"]+)"\]/)?.[1] ?? ''
      const content = values[name]
      return content === undefined ? null : { getAttribute: () => content }
    },
  }
}

describe('frontend API configuration', () => {
  it('normalizes repeated trailing slashes in configured paths', () => {
    expect(normalizePath('/shorten///')).toBe('/shorten')
    expect(normalizePath('////')).toBe('/')
  })

  it('posts shortening to the production home path when the page is mounted at /shorten', () => {
    const config = createFrontendConfig({
      windowRef: {
        location: { origin: 'https://short.example', pathname: '/shorten' },
      },
      documentRef: documentWithMeta({}),
    })

    expect(config.workerOrigin).toBe('https://short.example')
    expect(config.homePath).toBe('/shorten')
    expect(config.shortenApiPath).toBe('/shorten')
    expect(workerUrl(config.shortenApiPath, config)).toBe(
      'https://short.example/shorten',
    )
  })

  it('uses the configured Worker origin without confusing a GitHub Pages path for a route', () => {
    const config = createFrontendConfig({
      windowRef: {
        location: {
          origin: 'https://pages.example',
          pathname: '/shorten-url/',
        },
      },
      documentRef: documentWithMeta({
        'shorten-url-worker-origin': 'https://worker.example',
      }),
    })

    expect(config.workerOrigin).toBe('https://worker.example')
    expect(config.homePath).toBe('/')
    expect(workerUrl('/shorten', config)).toBe('https://worker.example/shorten')
  })

  it('keeps frontend and settings API paths rooted at /', () => {
    const config = createFrontendConfig({
      windowRef: {
        location: { origin: 'http://localhost:8787', pathname: '/' },
      },
      documentRef: documentWithMeta({}),
    })

    expect(config.homePath).toBe('/')
    expect(config.shortenApiPath).toBe('/')
  })

  it('falls back to the current origin when the public origin is invalid', () => {
    const config = createFrontendConfig({
      windowRef: {
        location: { origin: 'https://pages.example', pathname: '/' },
      },
      env: { VITE_WORKER_ORIGIN: 'javascript:alert(1)' },
    })

    expect(config.workerOrigin).toBe('https://pages.example')
    expect(config.workerOriginConfigured).toBe(true)
  })
})

describe('frontend API calls', () => {
  it('posts the shortener payload with the session cookie, not a Bearer header', async () => {
    const config = {
      workerOrigin: 'https://worker.example',
      shortenApiPath: '/',
    }
    const calls: Array<{
      url: string
      options: { headers: Record<string, string>; body: string }
    }> = []
    const shortUrl = await shortenUrl(
      { url: ' https://example.com/path ', customSlug: ' launch ' },
      config,
      async (url, options) => {
        calls.push({ url, options: options as never })
        return response({ short_url: 'https://worker.example/launch' }, 201)
      },
    )

    expect(shortUrl).toBe('https://worker.example/launch')
    expect(calls[0]?.url).toBe('https://worker.example/')
    expect(calls[0]?.options.headers.Authorization).toBeUndefined()
    expect(JSON.parse(calls[0]?.options.body ?? '{}')).toEqual({
      url: 'https://example.com/path',
      custom_slug: 'launch',
    })
  })

  it('posts an A/B split with trimmed destinations, weights, and fallback', async () => {
    const config = {
      workerOrigin: 'https://worker.example',
      shortenApiPath: '/',
    }
    const calls: Array<{ options: { body: string } }> = []
    await shortenUrl(
      {
        url: '',
        advanced: {
          mode: 'ab',
          destinations: [
            { url: ' https://a.example/ ', weight: ' 60 ', enabled: true },
            { url: 'https://b.example/', weight: '20', enabled: false },
          ],
          fallback: ' https://c.example/ ',
        },
      },
      config,
      async (_url, options) => {
        calls.push({ options: options as never })
        return response({ short_url: 'https://worker.example/abc' }, 201)
      },
    )

    expect(JSON.parse(calls[0]?.options.body ?? '{}')).toEqual({
      mode: 'ab',
      variants: [
        { url: 'https://a.example/', weight: '60', enabled: true },
        { url: 'https://b.example/', weight: '20', enabled: false },
      ],
      fallback: 'https://c.example/',
    })
  })

  it('posts IP rules with trimmed ranges, destinations, and the default', async () => {
    const config = {
      workerOrigin: 'https://worker.example',
      shortenApiPath: '/',
    }
    const calls: Array<{ options: { body: string } }> = []
    await shortenUrl(
      {
        url: '',
        customSlug: 'vip',
        advanced: {
          mode: 'ip',
          rules: [
            {
              cidr: ' 203.0.113.0/24 ',
              url: ' https://vip.example/ ',
              enabled: true,
            },
            {
              cidr: '198.51.100.0/24',
              url: 'https://off.example/',
              enabled: false,
            },
          ],
          fallback: ' https://default.example/ ',
        },
      },
      config,
      async (_url, options) => {
        calls.push({ options: options as never })
        return response({ short_url: 'https://worker.example/vip' }, 201)
      },
    )

    expect(JSON.parse(calls[0]?.options.body ?? '{}')).toEqual({
      mode: 'ip',
      rules: [
        { cidr: '203.0.113.0/24', url: 'https://vip.example/', enabled: true },
        {
          cidr: '198.51.100.0/24',
          url: 'https://off.example/',
          enabled: false,
        },
      ],
      fallback: 'https://default.example/',
      custom_slug: 'vip',
    })
  })
})

describe('Flagship page link', () => {
  it('follows the app path', () => {
    expect(flagshipPageHref('/shorten')).toBe('/shorten/flagship')
    expect(flagshipPageHref('/shorten/')).toBe('/shorten/flagship')
    expect(flagshipPageHref('/')).toBe('/flagship')
  })
})

describe('Links page link', () => {
  it('follows the app path', () => {
    expect(linksPageHref('/shorten')).toBe('/shorten/links')
    expect(linksPageHref('/')).toBe('/links')
  })
})
