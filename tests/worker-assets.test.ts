import {
  afterEach,
  beforeAll,
  describe,
  expect,
  it,
  type Mock,
  vi,
} from 'vitest'
import { createWorkerHandler } from '../src/lib/app/index.ts'
import { isFrontendAssetPath } from '../src/lib/features/assets/service/assets.ts'
import type { FlagshipAdapter } from '../src/lib/features/flagship/service/index.ts'
import { createResponses } from '../src/lib/shared/responses.ts'
import type { ConfigOverrides, WorkerEnv } from '../src/lib/shared/types.ts'
import {
  createAssetsBinding,
  createWorkerEnvironment,
} from './mocks/cloudflare-workers.ts'
import {
  bearerHeaders,
  createAuthEnv,
  mintToken,
} from './mocks/pattern-tokens.ts'

afterEach(() => {
  vi.unstubAllGlobals()
})

const authEnv = createAuthEnv()
let memberToken = ''

beforeAll(async () => {
  memberToken = await mintToken(authEnv, 'member')
})

function memberHeaders(): Record<string, string> {
  return bearerHeaders(memberToken)
}

function request(path: string, options: RequestInit = {}): Request {
  return new Request(`https://short.example${path}`, options)
}

function createAssets() {
  return createAssetsBinding({
    '/': new Response('<html><body>worker shell</body></html>', {
      headers: { 'content-type': 'text/html;charset=UTF-8' },
    }),
    '/docs/index.html': new Response(
      '<html><body><h1>Shorten URL</h1><p>Documentation and API reference</p></body></html>',
      { headers: { 'content-type': 'text/html;charset=UTF-8' } },
    ),
    '/assets/main.js': new Response("console.log('asset');", {
      headers: { 'content-type': 'text/javascript;charset=UTF-8' },
    }),
    '/about': new Response(
      '<html><body><h1>How to use Shorten URL</h1><p>Destination URL</p><h2>Configuration Options</h2><h2>Troubleshooting</h2><h2>Deployment Checklist</h2></body></html>',
      { headers: { 'content-type': 'text/html;charset=UTF-8' } },
    ),
    '/api/': new Response(
      '<div id="swagger-ui"></div><script>SwaggerUIBundle()</script>',
      {
        headers: { 'content-type': 'text/html;charset=UTF-8' },
      },
    ),
    '/api/openapi.yaml': new Response('openapi: 3.1.0', {
      headers: { 'content-type': 'application/yaml;charset=UTF-8' },
    }),
    '/favicon.svg': new Response('<svg></svg>', {
      headers: { 'content-type': 'image/svg+xml' },
    }),
  })
}

type Assets = ReturnType<typeof createAssets>

function createEnvironment(
  assets?: unknown,
  overrides: Record<string, unknown> = {},
): WorkerEnv {
  return createWorkerEnvironment({ assets, ...authEnv, ...overrides })
}

function linksGet(env: WorkerEnv): Mock {
  return (env.LINKS as unknown as { get: Mock }).get
}

function createHandler(
  options: {
    flagshipAdapter?: unknown
    configOverrides?: ConfigOverrides
  } = {},
): ReturnType<typeof createWorkerHandler> {
  return createWorkerHandler({
    flagshipAdapter: (options.flagshipAdapter || {
      evaluate: vi.fn().mockResolvedValue({ outcome: 'unmatched' }),
    }) as FlagshipAdapter,
    configOverrides: options.configOverrides,
  })
}

function pathnameOf(assets: Assets, index: number): string {
  return new URL((assets.calls[index] as Request).url).pathname
}

describe('Worker-hosted frontend assets', () => {
  it('serves the tabbed frontend shell at the root', async () => {
    const assets = createAssets()
    const worker = createHandler()

    const response = await worker(
      request('/', { headers: memberHeaders() }),
      createEnvironment(assets),
    )

    expect(response.status).toBe(200)
    expect(await response.text()).toContain('worker shell')
    expect(assets.fetch).toHaveBeenCalledTimes(1)
    expect(pathnameOf(assets, 0)).toBe('/')
  })

  it('mounts the product at its configured path and serves bundled docs from the root', async () => {
    const assets = createAssets()
    const pagesFetch = vi
      .fn()
      .mockImplementation(async () => new Response('documentation'))
    vi.stubGlobal('fetch', pagesFetch)
    const flagshipAdapter = {
      evaluate: vi.fn().mockResolvedValue({ outcome: 'unmatched' }),
    }
    const worker = createHandler({
      configOverrides: {
        frontend: {
          homePath: '/shorten',
          url: 'https://docs.example/',
          pagesBase: 'https://docs.example/',
        },
      },
      flagshipAdapter,
    })
    const environment = createEnvironment(assets)

    const homepage = await worker(request('/'), environment)
    expect(homepage.status).toBe(200)
    expect(await homepage.text()).toContain('Documentation and API reference')
    expect(pathnameOf(assets, 0)).toBe('/docs/index.html')

    const apiDocs = await worker(request('/api/'), environment)
    expect(apiDocs.status).toBe(200)
    expect(await apiDocs.text()).toContain('SwaggerUIBundle')
    expect(pathnameOf(assets, 1)).toBe('/api/')

    const apiSpec = await worker(request('/api/openapi.yaml'), environment)
    expect(apiSpec.status).toBe(200)
    expect(await apiSpec.text()).toContain('openapi: 3.1.0')
    expect(pathnameOf(assets, 2)).toBe('/api/openapi.yaml')

    const product = await worker(
      request('/shorten', { headers: memberHeaders() }),
      environment,
    )
    expect(product.status).toBe(200)
    expect(await product.text()).toContain('worker shell')
    expect(pathnameOf(assets, 3)).toBe('/')
    expect(assets.fetch).toHaveBeenCalledTimes(4)
    expect(pagesFetch).not.toHaveBeenCalled()
    expect(flagshipAdapter.evaluate).toHaveBeenCalledTimes(1)
  })

  it('serves the website usage guide at /about without fetching the root docs page', async () => {
    const assets = createAssets()
    const pagesFetch = vi.fn()
    vi.stubGlobal('fetch', pagesFetch)
    const flagshipAdapter = { evaluate: vi.fn() }
    const worker = createHandler({
      configOverrides: {
        frontend: {
          homePath: '/shorten',
          url: 'https://docs.example/',
          pagesBase: 'https://docs.example/',
        },
      },
      flagshipAdapter,
    })
    const environment = createEnvironment(assets)

    const trailingSlash = await worker(
      request('/about/?from=footer'),
      environment,
    )
    expect(trailingSlash.status).toBe(308)
    expect(trailingSlash.headers.get('location')).toBe(
      'https://short.example/about?from=footer',
    )

    const apiIndex = await worker(request('/api?from=footer'), environment)
    expect(apiIndex.status).toBe(308)
    expect(apiIndex.headers.get('location')).toBe(
      'https://short.example/api/?from=footer',
    )

    const about = await worker(request('/about'), environment)
    expect(about.status).toBe(200)
    const page = await about.text()
    expect(page).toContain('How to use Shorten URL')
    expect(page).toContain('Configuration Options')
    expect(page).toContain('Troubleshooting')
    expect(page).toContain('Deployment Checklist')
    expect(pathnameOf(assets, 0)).toBe('/about')
    expect(assets.fetch).toHaveBeenCalledTimes(1)
    expect(flagshipAdapter.evaluate).not.toHaveBeenCalled()
    expect(pagesFetch).not.toHaveBeenCalled()
  })

  it('removes settings page routes while keeping settings APIs protected', async () => {
    const assets = createAssets()
    const worker = createHandler()
    const environment = createEnvironment(assets)

    const removed = await worker(request('/settings'), environment)
    expect(removed.status).toBe(404)
    expect(((await removed.json()) as { message: string }).message).toBe(
      'Settings route not found',
    )
    expect(assets.fetch).not.toHaveBeenCalled()

    const deniedApi = await worker(request('/settings/api/flags'), environment)
    expect(deniedApi.status).toBe(401)
    expect(assets.fetch).not.toHaveBeenCalled()

    const nested = await worker(
      request('/settings/advanced', { headers: memberHeaders() }),
      environment,
    )
    expect(nested.status).toBe(404)
    expect(((await nested.json()) as { message: string }).message).toBe(
      'Settings route not found',
    )
    expect(assets.fetch).not.toHaveBeenCalled()
  })

  it('checks the PAT before path or route checks on every POST', async () => {
    const assets = createAssets()
    const environment = createEnvironment(assets)
    const worker = createHandler()

    const unknownPath = await worker(
      request('/not-an-api', { method: 'POST', body: '{}' }),
      environment,
    )
    expect(unknownPath.status).toBe(401)
    expect(assets.fetch).not.toHaveBeenCalled()
  })

  it('requires a PAT for POST /shorten on any host', async () => {
    const assets = createAssets()
    const environment = createEnvironment(assets, {
      FRONTEND_HOME_PATH: '/shorten',
    })
    const worker = createHandler()

    const unauthenticated = await worker(
      new Request('https://direct-worker.example/shorten', {
        method: 'POST',
        body: '{}',
      }),
      environment,
    )
    expect(unauthenticated.status).toBe(401)

    const authenticated = await worker(
      new Request('https://direct-worker.example/shorten', {
        method: 'POST',
        headers: memberHeaders(),
        body: '{}',
      }),
      environment,
    )
    expect(authenticated.status).toBe(400)
    expect(assets.fetch).not.toHaveBeenCalled()
  })

  it('removes HEAD settings pages and keeps settings APIs ahead of assets', async () => {
    const assets = createAssets()
    const worker = createHandler()
    const environment = createEnvironment(assets)

    const shell = await worker(
      request('/settings/', { method: 'HEAD', headers: memberHeaders() }),
      environment,
    )
    expect(shell.status).toBe(404)
    expect(assets.fetch).not.toHaveBeenCalled()

    const api = await worker(
      request('/settings/api', { headers: memberHeaders() }),
      environment,
    )
    expect(api.status).toBe(404)
    expect(((await api.json()) as { message: string }).message).toBe(
      'Settings route not found',
    )
    expect(assets.fetch).not.toHaveBeenCalled()
  })

  it('keeps APIs, redirects, and unknown paths out of the React shell', async () => {
    const assets = createAssets()
    const environment = createEnvironment(assets, {
      FRONTEND_HOME_PATH: '/shorten',
    })
    linksGet(environment).mockImplementation(async (key: string) =>
      key === 'launch' ? 'https://destination.example/path' : null,
    )
    const worker = createHandler()

    const deniedShorten = await worker(
      request('/shorten', { method: 'POST', body: '{}' }),
      environment,
    )
    expect(deniedShorten.status).toBe(401)

    const pageWithoutSession = await worker(request('/shorten'), environment)
    expect(pageWithoutSession.status).toBe(302)
    expect(pageWithoutSession.headers.get('location')).toBe(
      'https://short.example/auth?next=%2Fshorten',
    )

    const unknownShortenPath = await worker(
      request('/shorten/missing'),
      environment,
    )
    expect(unknownShortenPath.status).toBe(404)
    expect(
      ((await unknownShortenPath.json()) as { message: string }).message,
    ).toBe('API route not found')

    const unknownApi = await worker(request('/api/unknown'), environment)
    expect(unknownApi.status).toBe(404)
    expect(((await unknownApi.json()) as { message: string }).message).toBe(
      'API route not found',
    )

    const redirect = await worker(request('/launch'), environment)
    expect(redirect.status).toBe(302)
    expect(redirect.headers.get('location')).toBe(
      'https://destination.example/path',
    )

    const unknown = await worker(request('/missing'), environment)
    expect(unknown.status).toBe(404)
    expect(((await unknown.json()) as { message: string }).message).toBe(
      'URL not found',
    )
    expect(assets.fetch).not.toHaveBeenCalled()
  })

  it('delegates only known static asset paths', async () => {
    const assets = createAssets()
    const worker = createHandler()
    const environment = createEnvironment(assets)

    const asset = await worker(request('/assets/main.js?cache=1'), environment)
    expect(asset.status).toBe(200)
    expect(pathnameOf(assets, 0)).toBe('/assets/main.js')

    expect(isFrontendAssetPath('/assets/.env')).toBe(false)
    expect(isFrontendAssetPath('/assets/%2e%2e/secret.js')).toBe(false)
    expect(isFrontendAssetPath('/assets/main.js')).toBe(true)
    expect(assets.fetch).toHaveBeenCalledTimes(1)
  })

  it('serves the SVG favicon for legacy ICO requests', async () => {
    const assets = createAssets()
    const worker = createHandler()

    const response = await worker(
      request('/favicon.ico'),
      createEnvironment(assets),
    )

    expect(response.status).toBe(302)
    expect(response.headers.get('location')).toBe(
      'https://short.example/favicon.svg',
    )
    expect(assets.fetch).not.toHaveBeenCalled()
  })

  it('returns a controlled failure when the asset binding is unavailable', async () => {
    const worker = createHandler()
    const response = await worker(
      request('/', { headers: memberHeaders() }),
      createEnvironment(),
    )

    expect(response.status).toBe(503)
    expect(await response.text()).toBe('Frontend assets are unavailable')
  })

  it('returns a controlled failure when the asset binding throws', async () => {
    const worker = createHandler()
    const assets = {
      fetch: vi.fn().mockRejectedValue(new Error('binding unavailable')),
    }
    const response = await worker(
      request('/assets/main.js'),
      createEnvironment(assets),
    )

    expect(response.status).toBe(503)
    expect(await response.text()).toBe('Frontend assets are unavailable')
  })

  it('rejects malformed and encoded unsafe asset paths', () => {
    for (const pathname of [
      '/assets/%',
      '/assets/%00main.js',
      '/assets/%2fsecret.js',
      '/assets/%252e%252e/secret.js',
      '/assets/main\\file.js',
    ]) {
      expect(isFrontendAssetPath(pathname)).toBe(false)
    }
  })
})

describe('legacy hosted-page fallbacks', () => {
  it('does not fetch when legacy pages are unconfigured', async () => {
    const fetchMock = vi.fn()
    vi.stubGlobal('fetch', fetchMock)
    const responses = createResponses({
      worker: { cors: 'off' },
      endpoints: {},
    })

    try {
      const hostedPage = await responses.fetchHostedPage('', 502)
      expect(hostedPage.status).toBe(502)
      expect(await hostedPage.text()).toBe('Page is not configured')

      const notFound = await responses.notFound()
      expect(notFound.status).toBe(404)
      expect(((await notFound.json()) as { message: string }).message).toBe(
        'URL not found',
      )

      const error = await responses.errorResponse(
        'Request failed',
        502,
        new Request('https://x'),
      )
      expect(error.status).toBe(502)
      expect(((await error.json()) as { message: string }).message).toBe(
        'Request failed',
      )

      const interstitial = await responses.fetchInterstitial('', '')
      expect(interstitial.status).toBe(503)
      expect(await interstitial.text()).toBe(
        'Redirect interstitial is not configured',
      )
      expect(fetchMock).not.toHaveBeenCalled()
    } finally {
      vi.unstubAllGlobals()
    }
  })
})
