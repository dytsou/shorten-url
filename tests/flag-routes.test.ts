import { describe, expect, it, vi } from 'vitest'
import { createFlagRoutes } from '../src/lib/features/flagship/handler/routes.ts'
import type { FlagshipAdapter } from '../src/lib/features/flagship/service/index.ts'
import type { AuthResult } from '../src/lib/middleware/auth.ts'
import type { Responses } from '../src/lib/shared/responses.ts'

const allowAll = () =>
  vi.fn().mockResolvedValue({ ok: true } satisfies AuthResult)

function shortener(): Pick<Responses, 'jsonResponse'> & {
  errorResponse: unknown
} {
  return {
    jsonResponse(payload: unknown, status = 200) {
      return new Response(JSON.stringify(payload), { status })
    },
    errorResponse: vi.fn(
      async (_message: string, status: number) =>
        new Response('error', { status }),
    ),
  } as unknown as Pick<Responses, 'jsonResponse'> & { errorResponse: unknown }
}

function accessRequest(
  url: string,
  extraHeaders: Record<string, string> = {},
  cf: Record<string, string> = { country: 'SG' },
): Request {
  const request = new Request(`https://short.example${url}`, {
    headers: extraHeaders,
  })
  Object.defineProperty(request, 'cf', { value: cf })
  return request
}

function adapterMock(methods: Record<string, unknown>): FlagshipAdapter {
  return methods as unknown as FlagshipAdapter
}

describe('Flagship route adapters', () => {
  it('evaluates the shortening page once and redirects only on a match', async () => {
    const adapter = {
      evaluate: vi.fn().mockResolvedValue({
        outcome: 'matched',
        destination: 'https://variant.example',
      }),
    }
    const routes = createFlagRoutes({
      prefix: '/settings',
      shorteningPath: '/',
      shortener: shortener(),
      adapter: adapterMock(adapter),
      authorize: allowAll(),
    })

    const response = (await routes.evaluateShortening(
      accessRequest('/'),
      '/',
    )) as Response
    expect(response.status).toBe(302)
    expect(response.headers.get('location')).toBe('https://variant.example/')
    expect(response.headers.get('set-cookie')).toContain(
      'shorten-url-targeting-key=',
    )
    expect(adapter.evaluate).toHaveBeenCalledTimes(1)
  })

  it('persists a sticky targeting key even when the rollout falls through', async () => {
    const targetingKey = 'visitor-key-1234567890'
    const adapter = {
      evaluate: vi.fn().mockResolvedValue({ outcome: 'unmatched' }),
    }
    const routes = createFlagRoutes({
      prefix: '/settings',
      shorteningPath: '/',
      shortener: shortener(),
      adapter: adapterMock(adapter),
      authorize: allowAll(),
      createTargetingKey: () => targetingKey,
    })

    const first = (await routes.evaluateShortening(
      accessRequest('/'),
      '/',
      async () => new Response('landing page'),
    )) as Response
    expect(await first.text()).toBe('landing page')
    expect(first.headers.get('set-cookie')).toContain(`${targetingKey};`)
    expect(first.headers.get('set-cookie')).toContain(
      'HttpOnly; Secure; SameSite=Lax',
    )
    expect(adapter.evaluate).toHaveBeenLastCalledWith('SG', { targetingKey })

    const repeated = (await routes.evaluateShortening(
      accessRequest('/', {
        Cookie: `shorten-url-targeting-key=${targetingKey}`,
      }),
      '/',
      async () => new Response('landing page'),
    )) as Response
    expect(repeated.headers.get('set-cookie')).toBeNull()
    expect(adapter.evaluate).toHaveBeenLastCalledWith('SG', { targetingKey })
  })

  it('passes bounded geo, language, and campaign context to evaluation', async () => {
    const adapter = {
      evaluate: vi.fn().mockResolvedValue({ outcome: 'unmatched' }),
    }
    const routes = createFlagRoutes({
      prefix: '/settings',
      shorteningPath: '/',
      shortener: shortener(),
      adapter: adapterMock(adapter),
      authorize: allowAll(),
      createTargetingKey: () => 'visitor-key-1234567890',
    })

    await routes.evaluateShortening(
      accessRequest(
        '/?utm_source=spring-launch&utm_medium=email&utm_campaign=may',
        { 'Accept-Language': 'en-US,en;q=0.9' },
        {
          country: 'US',
          regionCode: 'TX',
          continent: 'NA',
          timezone: 'America/Chicago',
          postalCode: '78701',
        },
      ),
      '/',
      async () => new Response('landing page'),
    )

    expect(adapter.evaluate).toHaveBeenCalledWith('US', {
      targetingKey: 'visitor-key-1234567890',
      context: {
        regionCode: 'TX',
        continent: 'NA',
        timezone: 'America/Chicago',
        language: 'en-us',
        utmSource: 'spring-launch',
        utmMedium: 'email',
        utmCampaign: 'may',
      },
    })
  })

  it('removes standalone settings pages without evaluating them', async () => {
    const adapter = { evaluate: vi.fn(), listFlags: vi.fn() }
    const routes = createFlagRoutes({
      prefix: '/settings',
      shorteningPath: '/',
      shortener: shortener(),
      adapter: adapterMock(adapter),
      authorize: allowAll(),
    })

    const response = (await routes.handleSettings(
      accessRequest('/settings'),
      '/settings',
    )) as Response
    expect(response.status).toBe(404)
    expect(((await response.json()) as { message: string }).message).toBe(
      'Settings route not found',
    )
    expect(adapter.evaluate).not.toHaveBeenCalled()

    const unauthenticated = (await routes.handleSettings(
      new Request('https://short.example/settings'),
      '/settings',
    )) as Response
    expect(unauthenticated.status).toBe(404)
  })

  it('supports the example root convention without treating settings as a slug', async () => {
    const adapter = {
      evaluate: vi.fn().mockResolvedValue({ outcome: 'unmatched' }),
    }
    const routes = createFlagRoutes({
      prefix: '/settings',
      shorteningPath: '/',
      shortener: shortener(),
      adapter: adapterMock(adapter),
      authorize: allowAll(),
    })
    expect(await routes.evaluateShortening(accessRequest('/'), '/')).toBeNull()
    expect(adapter.evaluate).toHaveBeenCalledTimes(1)
    const settingsPage = (await routes.handleSettings(
      accessRequest('/settings'),
      '/settings',
    )) as Response
    expect(settingsPage.status).toBe(404)
    expect(((await settingsPage.json()) as { message: string }).message).toBe(
      'Settings route not found',
    )
  })

  it('passes settings mutations to the management API once authorized', async () => {
    const adapter = { createFlag: vi.fn() }
    const authorize = allowAll()
    const routes = createFlagRoutes({
      prefix: '/settings',
      shorteningPath: '/',
      shortener: shortener(),
      adapter: adapterMock(adapter),
      authorize,
    })
    const request = new Request('https://short.example/settings/api/flag', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '{}',
    })

    const response = (await routes.handleSettings(
      request,
      '/settings/api/flag',
    )) as Response
    expect(authorize).toHaveBeenCalledWith(request)
    expect(response.status).toBe(400)
  })
})
