import { describe, expect, it } from 'vitest'
import { handleLinksPage } from '../src/lib/features/links/handler/index.ts'
import { sha512Hex } from '../src/lib/shared/crypto.ts'
import {
  encodeRulesValue,
  encodeSplitValue,
} from '../src/lib/shared/link/index.ts'
import { createRuntimeConfig } from '../src/lib/shared/runtime-config.ts'
import type { WorkerEnv } from '../src/lib/shared/types.ts'
import { createLinksKv, type LinksKv } from './mocks/links-kv.ts'
import { createAuthEnv, mintToken } from './mocks/pattern-tokens.ts'

const ORIGIN = 'https://short.example'
const worker = createRuntimeConfig({}).worker
const A = 'https://a.example/'
const B = 'https://b.example/'

function links(env: WorkerEnv): LinksKv {
  return env.LINKS as LinksKv
}

async function session(): Promise<{ env: WorkerEnv; cookie: string }> {
  const env: WorkerEnv = {
    ...createAuthEnv(),
    LINKS: createLinksKv() as unknown as KVNamespace,
  }
  const token = await mintToken(env, 'member')
  return { env, cookie: `shorten_url_pat=${token}` }
}

function post(
  cookie: string,
  path: string,
  fields: Record<string, string>,
  origin = ORIGIN,
): Request {
  return new Request(`${ORIGIN}${path}`, {
    method: 'POST',
    headers: {
      cookie,
      origin,
      'content-type': 'application/x-www-form-urlencoded',
    },
    body: new URLSearchParams(fields).toString(),
  })
}

function run(request: Request, env: WorkerEnv): Promise<Response> {
  return handleLinksPage(request, env, { homePath: '/shorten', worker })
}

describe('short-link list page', () => {
  it('sends a visitor without a session to the token page', async () => {
    const { env } = await session()
    const response = await run(new Request(`${ORIGIN}/shorten/links`), env)
    expect(response.status).toBe(303)
    expect(response.headers.get('location')).toBe(
      '/auth?next=%2Fshorten%2Flinks',
    )
  })

  it('lists every link type without edit controls or reverse-index hash keys', async () => {
    const { env, cookie } = await session()
    env.LINKS = createLinksKv({
      promo: A,
      campaign: encodeSplitValue(
        [
          { url: A, weight: 50, enabled: true },
          { url: B, weight: 50, enabled: true },
        ],
        true,
        B,
      ),
      vip: encodeRulesValue(
        [{ cidr: '203.0.113.0/24', url: A, enabled: true }],
        B,
        true,
      ),
      ['a'.repeat(128)]: 'promo',
    }) as unknown as KVNamespace
    const html = await (
      await run(
        new Request(`${ORIGIN}/shorten/links`, { headers: { cookie } }),
        env,
      )
    ).text()
    expect(html).toContain('/promo')
    expect(html).toContain('/campaign')
    expect(html).toContain('/vip')
    expect(html).toContain('A/B split')
    expect(html).not.toContain('a'.repeat(128))
    expect(html).not.toContain('edit=')
    expect(html).not.toContain('id="link-form"')
  })

  it('disables a plain link as a stored envelope and enables it back to a plain URL', async () => {
    const { env, cookie } = await session()
    env.LINKS = createLinksKv({ promo: A }) as unknown as KVNamespace
    await run(post(cookie, '/shorten/links/toggle', { key: 'promo' }), env)
    expect(JSON.parse((await links(env).get('promo')) as string)).toMatchObject(
      { kind: 'single', url: A, enabled: false },
    )
    await run(post(cookie, '/shorten/links/toggle', { key: 'promo' }), env)
    expect(await links(env).get('promo')).toBe(A)
  })

  it('disables an A/B split without touching its destinations', async () => {
    const { env, cookie } = await session()
    const split = encodeSplitValue(
      [{ url: A, weight: 50, enabled: true }],
      true,
      B,
    )
    env.LINKS = createLinksKv({ campaign: split }) as unknown as KVNamespace
    await run(post(cookie, '/shorten/links/toggle', { key: 'campaign' }), env)
    expect(
      JSON.parse((await links(env).get('campaign')) as string),
    ).toMatchObject({ kind: 'split', enabled: false, fallback: B })
  })

  it('deletes a link', async () => {
    const { env, cookie } = await session()
    const hash = sha512Hex(A)
    env.LINKS = createLinksKv({
      promo: A,
      [hash]: 'promo',
    }) as unknown as KVNamespace
    const response = await run(
      post(cookie, '/shorten/links/delete', { key: 'promo' }),
      env,
    )
    expect(response.status).toBe(303)
    expect(await links(env).get('promo')).toBeNull()
    expect(await links(env).get(hash)).toBeNull()
  })

  it('does not create or save links from this page anymore', async () => {
    const { env, cookie } = await session()
    const response = await run(
      post(cookie, '/shorten/links/save', {
        intent: 'create',
        key: 'new',
        mode: 'single',
        url: A,
      }),
      env,
    )
    expect(response.status).toBe(404)
    expect(await links(env).get('new')).toBeNull()
  })

  it('refuses a cross-origin toggle even with a valid session', async () => {
    const { env, cookie } = await session()
    env.LINKS = createLinksKv({ promo: A }) as unknown as KVNamespace
    const response = await run(
      post(
        cookie,
        '/shorten/links/toggle',
        { key: 'promo' },
        'https://attacker.example',
      ),
      env,
    )
    expect(response.status).toBe(403)
    expect(await links(env).get('promo')).toBe(A)
  })
})
