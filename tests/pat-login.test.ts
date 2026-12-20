import { describe, expect, it } from 'vitest'
import {
  handleLoginRequest,
  safeNextPath,
} from '../src/features/pat-login/handler/index.ts'
import type { WorkerEnv } from '../src/shared/types.ts'
import { createAuthEnv, mintToken } from './mocks/pattern-tokens.ts'

const ORIGIN = 'https://short.example'

function form(fields: Record<string, string>): string {
  return new URLSearchParams(fields).toString()
}

function postLogin(
  env: WorkerEnv,
  fields: Record<string, string>,
  headers: Record<string, string> = {},
): Promise<Response> {
  return handleLoginRequest(
    new Request(`${ORIGIN}/auth`, {
      method: 'POST',
      headers: {
        origin: ORIGIN,
        'content-type': 'application/x-www-form-urlencoded',
        ...headers,
      },
      body: form(fields),
    }),
    env,
    '/shorten',
  )
}

describe('PAT login page', () => {
  it('serves the frontend shell at /auth for a visitor without a session', async () => {
    const env = {
      ...createAuthEnv(),
      ASSETS: {
        fetch: () =>
          Promise.resolve(
            new Response('<!doctype html><div id="root"></div>', {
              headers: { 'content-type': 'text/html;charset=UTF-8' },
            }),
          ),
      },
    } as unknown as WorkerEnv
    const response = await handleLoginRequest(
      new Request(`${ORIGIN}/auth?next=/shorten`),
      env,
      '/shorten',
    )
    expect(response.status).toBe(200)
    expect(await response.text()).toContain('id="root"')
  })

  it('sends a valid token to the requested page with an HttpOnly session cookie', async () => {
    const env = createAuthEnv()
    const token = await mintToken(env, 'member')
    const response = await postLogin(env, { token, next: '/shorten?from=docs' })

    expect(response.status).toBe(303)
    expect(response.headers.get('location')).toBe('/shorten?from=docs')
    const cookie = response.headers.get('set-cookie') as string
    expect(cookie).toContain(`shorten_url_pat=${token}`)
    expect(cookie).toContain('HttpOnly')
    expect(cookie).toContain('Secure')
    expect(cookie).toContain('SameSite=Strict')
  })

  it('returns to the login page with an error for a token that cannot open the app', async () => {
    const response = await postLogin(createAuthEnv(), {
      token: 'pat.nope',
      next: '/shorten',
    })

    expect(response.status).toBe(303)
    expect(response.headers.get('location')).toBe(
      '/auth?next=%2Fshorten&error=1',
    )
    expect(response.headers.get('set-cookie')).toBeNull()
  })

  it('refuses a login posted from another origin', async () => {
    const env = createAuthEnv()
    const token = await mintToken(env, 'member')
    const response = await postLogin(
      env,
      { token, next: '/shorten' },
      { origin: 'https://attacker.example' },
    )
    expect(response.status).toBe(403)
    expect(response.headers.get('set-cookie')).toBeNull()
  })

  it('skips the form when the session already opens the app', async () => {
    const env = createAuthEnv()
    const token = await mintToken(env, 'member')
    const response = await handleLoginRequest(
      new Request(`${ORIGIN}/auth?next=/shorten`, {
        headers: { cookie: `shorten_url_pat=${token}` },
      }),
      env,
      '/shorten',
    )
    expect(response.status).toBe(303)
    expect(response.headers.get('location')).toBe('/shorten')
  })
})

describe('safeNextPath', () => {
  it.each([
    ['//evil.example/x', '/'],
    ['https://evil.example/', '/'],
    ['/\\evil.example', '/'],
    ['/auth?next=/', '/'],
    [undefined, '/'],
  ])('falls back for %s', (value, fallback) => {
    expect(safeNextPath(value, fallback)).toBe(fallback)
  })

  it('keeps same-site paths with their query', () => {
    expect(safeNextPath('/shorten?utm_source=x', '/')).toBe(
      '/shorten?utm_source=x',
    )
  })
})
