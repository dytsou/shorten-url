import { describe, expect, it } from 'vitest'
import {
  authorizeRequest,
  createAuthPattern,
  handleAdminRequest,
  isAdminPath,
} from '../src/lib/middleware/auth.ts'
import {
  bearerHeaders,
  createAuthEnv,
  mintToken,
  TEST_PATTERN_SECRET,
} from './mocks/pattern-tokens.ts'

function request(
  method: string,
  path: string,
  headers: Record<string, string> = {},
): Request {
  return new Request(`https://short.example${path}`, { method, headers })
}

describe('Pattern access tokens', () => {
  it('fails closed when the secret or token store is not bound', async () => {
    const result = await authorizeRequest(request('POST', '/'), {})
    expect(result).toEqual({
      ok: false,
      status: 503,
      message: 'Authentication is not configured',
      reason: 'auth_unconfigured',
    })
  })

  it('returns 401 for a missing, malformed, or foreign token', async () => {
    const env = createAuthEnv()
    const foreign = await mintToken(
      { ...env, PATTERN_SECRET: 'another-secret-0123456789abcdefghij' },
      'member',
    )

    for (const headers of [
      {},
      { Authorization: 'Basic abc' },
      bearerHeaders('nope.nope.nope'),
    ]) {
      const result = await authorizeRequest(
        request('POST', '/shorten', headers),
        env,
      )
      expect(result).toMatchObject({
        ok: false,
        status: 401,
        message: 'A valid access token is required',
      })
    }
    const result = await authorizeRequest(
      request('POST', '/shorten', bearerHeaders(foreign)),
      env,
    )
    expect(result).toMatchObject({ ok: false, status: 401 })
  })

  it('accepts a member token only for the shortening and flag-management grants', async () => {
    const env = createAuthEnv()
    const token = await mintToken(env, 'member')
    const headers = bearerHeaders(token)

    for (const [method, path] of [
      ['POST', '/'],
      ['POST', '/shorten'],
      ['GET', '/settings/api/flags'],
      ['POST', '/settings/api/flag'],
      ['PUT', '/settings/api/flag/shorten-routing'],
      ['POST', '/settings/api/flag/shorten-routing/publish'],
    ] as [string, string][]) {
      expect(
        await authorizeRequest(request(method, path, headers), env),
        `${method} ${path}`,
      ).toEqual({
        ok: true,
      })
    }

    for (const [method, path] of [
      ['GET', '/'],
      ['POST', '/other'],
      ['POST', '/a%2Fb'],
      ['GET', '/admin/manage/'],
    ] as [string, string][]) {
      const result = await authorizeRequest(request(method, path, headers), env)
      expect(result, `${method} ${path}`).toMatchObject({
        ok: false,
        status: 403,
        message: 'This access token cannot use this endpoint',
      })
    }
  })

  it('accepts the Bearer scheme case-insensitively', async () => {
    const env = createAuthEnv()
    const token = await mintToken(env, 'member')
    const result = await authorizeRequest(
      request('POST', '/shorten', { authorization: `bearer   ${token}` }),
      env,
    )
    expect(result).toEqual({ ok: true })
  })

  it('stops accepting a token once it is revoked', async () => {
    const env = createAuthEnv()
    const token = await mintToken(env, 'member')
    const pattern = await createAuthPattern(env)
    const decision = (await pattern.verify(token)) as {
      ok: boolean
      claims: { jti: string }
    }
    expect(decision.ok).toBe(true)

    await pattern.revoke(decision.claims.jti)

    const result = await authorizeRequest(
      request('POST', '/shorten', bearerHeaders(token)),
      env,
    )
    expect(result).toMatchObject({ ok: false, status: 401, reason: 'revoked' })
  })

  it('owns the admin area only with an owner token', async () => {
    const env = createAuthEnv()
    const owner = await mintToken(env, 'owner')
    const member = await mintToken(env, 'member')

    expect(
      await authorizeRequest(
        request('GET', '/admin/manage/', bearerHeaders(owner)),
        env,
      ),
    ).toEqual({
      ok: true,
    })
    expect(
      await authorizeRequest(
        request('POST', '/shorten', bearerHeaders(owner)),
        env,
      ),
    ).toEqual({
      ok: true,
    })
    expect(
      await authorizeRequest(
        request('GET', '/admin/manage/', bearerHeaders(member)),
        env,
      ),
    ).toMatchObject({ ok: false, status: 403 })
  })
})

describe('admin area', () => {
  it('is mounted under /admin only', () => {
    expect(isAdminPath('/admin')).toBe(true)
    expect(isAdminPath('/admin/manage/')).toBe(true)
    expect(isAdminPath('/administrator')).toBe(false)
    expect(isAdminPath('/shorten')).toBe(false)
  })

  it('bootstraps one owner from the Worker secret and then refuses a second', async () => {
    const env = createAuthEnv()
    const bootstrap = () =>
      handleAdminRequest(
        new Request('https://short.example/admin/bootstrap', {
          method: 'POST',
          headers: {
            'content-type': 'application/json',
            'X-Pattern-Secret': TEST_PATTERN_SECRET,
          },
          body: '{}',
        }),
        env,
      )

    const first = await bootstrap()
    expect(first.status).toBe(200)
    const { token } = (await first.json()) as { token: string }
    expect(token).toMatch(/^pat\./)
    expect(
      await authorizeRequest(request('POST', '/', bearerHeaders(token)), env),
    ).toEqual({
      ok: true,
    })

    expect((await bootstrap()).status).toBe(409)
  })

  it('refuses admin requests when the secret or store is missing', async () => {
    const response = await handleAdminRequest(
      new Request('https://short.example/admin/login'),
      {},
    )
    expect(response.status).toBe(503)
    expect(await response.json()).toMatchObject({ status: 503 })
  })
})

describe('session cookie', () => {
  it('authorizes a same-origin write from the session cookie', async () => {
    const env = createAuthEnv()
    const token = await mintToken(env, 'member')
    const request = new Request('https://short.example/shorten', {
      method: 'POST',
      headers: {
        cookie: `shorten_url_pat=${token}`,
        origin: 'https://short.example',
      },
      body: '{}',
    })
    expect(await authorizeRequest(request, env)).toEqual({ ok: true })
  })

  it('refuses a cookie-authenticated write from another origin', async () => {
    const env = createAuthEnv()
    const token = await mintToken(env, 'member')
    const request = new Request('https://short.example/shorten', {
      method: 'POST',
      headers: {
        cookie: `shorten_url_pat=${token}`,
        origin: 'https://attacker.example',
      },
      body: '{}',
    })
    expect(await authorizeRequest(request, env)).toMatchObject({
      ok: false,
      status: 403,
      reason: 'origin_denied',
    })
  })

  it('lets an explicit Bearer header take precedence over the cookie', async () => {
    const env = createAuthEnv()
    const token = await mintToken(env, 'member')
    const request = new Request('https://short.example/shorten', {
      method: 'POST',
      headers: {
        cookie: `shorten_url_pat=${token}`,
        authorization: 'Bearer pat.invalid',
      },
      body: '{}',
    })
    expect(await authorizeRequest(request, env)).toMatchObject({
      ok: false,
      status: 401,
    })
  })
})
