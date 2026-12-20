import { describe, expect, it } from 'vitest'
import { handleLinksPage } from '../src/lib/features/links/handler/index.ts'
import { sha512Hex } from '../src/lib/shared/crypto.ts'
import { encodeSplitValue } from '../src/lib/shared/link/index.ts'
import { createRuntimeConfig } from '../src/lib/shared/runtime-config.ts'
import type { WorkerEnv } from '../src/lib/shared/types.ts'
import { createLinksKv, type LinksKv } from './mocks/links-kv.ts'
import { createAuthEnv, mintToken } from './mocks/pattern-tokens.ts'

const ORIGIN = 'https://short.example'
const worker = createRuntimeConfig({}).worker
const A = 'https://a.example/'
const B = 'https://b.example/'

type Fields = Record<string, string | string[]>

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

function formBody(fields: Fields): string {
  const params = new URLSearchParams()
  for (const [name, value] of Object.entries(fields)) {
    for (const item of ([] as string[]).concat(value)) params.append(name, item)
  }
  return params.toString()
}

function save(cookie: string, fields: Fields, origin = ORIGIN): Request {
  return new Request(`${ORIGIN}/shorten/links/save`, {
    method: 'POST',
    headers: {
      cookie,
      origin,
      'content-type': 'application/x-www-form-urlencoded',
    },
    body: formBody(fields),
  })
}

function remove(cookie: string, key: string): Request {
  return new Request(`${ORIGIN}/shorten/links/delete`, {
    method: 'POST',
    headers: {
      cookie,
      origin: ORIGIN,
      'content-type': 'application/x-www-form-urlencoded',
    },
    body: new URLSearchParams({ key }).toString(),
  })
}

function run(request: Request, env: WorkerEnv): Promise<Response> {
  return handleLinksPage(request, env, { homePath: '/shorten', worker })
}

describe('short-link management page', () => {
  it('sends a visitor without a session to the token page', async () => {
    const { env } = await session()
    const response = await run(new Request(`${ORIGIN}/shorten/links`), env)
    expect(response.status).toBe(303)
    expect(response.headers.get('location')).toBe(
      '/auth?next=%2Fshorten%2Flinks',
    )
  })

  it('lists links and hides the reverse-index hash keys', async () => {
    const { env, cookie } = await session()
    env.LINKS = createLinksKv({
      promo: A,
      campaign: encodeSplitValue([
        { url: A, weight: 50, enabled: true },
        { url: B, weight: 50, enabled: true },
      ]),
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
    expect(html).toContain('A/B split')
    expect(html).not.toContain('value="ab"')
    expect(html).not.toContain('a'.repeat(128))
  })

  it('creates a single destination', async () => {
    const { env, cookie } = await session()
    const response = await run(
      save(cookie, {
        intent: 'create',
        key: 'promo',
        mode: 'single',
        url: A,
        weight: '100',
      }),
      env,
    )
    expect(response.status).toBe(303)
    expect(await links(env).get('promo')).toBe(A)
  })

  it('refuses to create an A/B split from the management page', async () => {
    const { env, cookie } = await session()
    const response = await run(
      save(cookie, {
        intent: 'create',
        key: 'campaign',
        mode: 'ab',
        url: [A],
        weight: ['70'],
        variant_on: '0',
        fallback: B,
      }),
      env,
    )
    expect(response.status).toBe(400)
    expect(await response.text()).toContain(
      'A/B links are created on the Shorten URL page.',
    )
    expect(await links(env).get('campaign')).toBeNull()
  })

  it('creates IP rules with a default', async () => {
    const { env, cookie } = await session()
    await run(
      save(cookie, {
        intent: 'create',
        key: 'vip',
        mode: 'rules',
        cidr: '203.0.113.0/24',
        rule_url: 'https://vip.example/',
        rule_on: '0',
        ip_fallback: A,
      }),
      env,
    )
    expect(JSON.parse((await links(env).get('vip')) as string)).toEqual({
      kind: 'rules',
      rules: [
        { cidr: '203.0.113.0/24', url: 'https://vip.example/', enabled: true },
      ],
      fallback: A,
      enabled: true,
    })
  })

  it('refuses to overwrite an existing key', async () => {
    const { env, cookie } = await session()
    env.LINKS = createLinksKv({ promo: A }) as unknown as KVNamespace
    const response = await run(
      save(cookie, {
        intent: 'create',
        key: 'promo',
        mode: 'single',
        url: B,
        weight: '100',
      }),
      env,
    )
    expect(response.status).toBe(409)
    expect(await links(env).get('promo')).toBe(A)
  })

  it('shows validation errors and keeps the draft', async () => {
    const { env, cookie } = await session()
    const response = await run(
      save(cookie, {
        intent: 'create',
        key: 'bad',
        mode: 'rules',
        cidr: 'not-an-ip',
        rule_url: A,
        rule_on: '0',
        ip_fallback: A,
      }),
      env,
    )
    expect(response.status).toBe(400)
    expect(await response.text()).toContain('Invalid IP address or range')
    expect(await links(env).get('bad')).toBeNull()
  })

  it('refuses to turn a single link into a split and keeps its reverse index', async () => {
    const { env, cookie } = await session()
    const hash = sha512Hex(A)
    env.LINKS = createLinksKv({
      promo: A,
      [hash]: 'promo',
    }) as unknown as KVNamespace
    const response = await run(
      save(cookie, {
        intent: 'update',
        key: 'promo',
        mode: 'ab',
        url: [A],
        weight: ['50'],
        variant_on: '0',
        fallback: B,
      }),
      env,
    )
    expect(response.status).toBe(400)
    expect(await links(env).get('promo')).toBe(A)
    expect(await links(env).get(hash)).toBe('promo')
  })

  it('does not open an existing A/B split in the editor', async () => {
    const { env, cookie } = await session()
    env.LINKS = createLinksKv({
      campaign: encodeSplitValue(
        [{ url: A, weight: 50, enabled: true }],
        true,
        B,
      ),
    }) as unknown as KVNamespace
    const html = await (
      await run(
        new Request(`${ORIGIN}/shorten/links?edit=campaign`, {
          headers: { cookie },
        }),
        env,
      )
    ).text()
    expect(html).toContain('A/B links cannot be edited here.')
    expect(html).not.toContain('Edit /campaign')
    expect(html).not.toContain('edit=campaign')
  })

  it('deletes a link', async () => {
    const { env, cookie } = await session()
    env.LINKS = createLinksKv({ promo: A }) as unknown as KVNamespace
    const response = await run(remove(cookie, 'promo'), env)
    expect(response.status).toBe(303)
    expect(await links(env).get('promo')).toBeNull()
  })

  it('refuses a cross-origin save even with a valid session', async () => {
    const { env, cookie } = await session()
    const response = await run(
      save(
        cookie,
        { intent: 'create', key: 'x', mode: 'single', url: A, weight: '100' },
        'https://attacker.example',
      ),
      env,
    )
    expect(response.status).toBe(403)
    expect(await links(env).get('x')).toBeNull()
  })
})

describe('enable and disable on the management page', () => {
  function toggle(cookie: string, key: string): Request {
    return new Request(`${ORIGIN}/shorten/links/toggle`, {
      method: 'POST',
      headers: {
        cookie,
        origin: ORIGIN,
        'content-type': 'application/x-www-form-urlencoded',
      },
      body: new URLSearchParams({ key }).toString(),
    })
  }

  it('disables a plain link as a stored envelope and enables it back to a plain URL', async () => {
    const { env, cookie } = await session()
    env.LINKS = createLinksKv({ promo: A }) as unknown as KVNamespace
    await run(toggle(cookie, 'promo'), env)
    expect(JSON.parse((await links(env).get('promo')) as string)).toMatchObject(
      {
        kind: 'single',
        url: A,
        enabled: false,
      },
    )
    await run(toggle(cookie, 'promo'), env)
    expect(await links(env).get('promo')).toBe(A)
  })
})

describe('adding rows on the management page', () => {
  it('re-renders with one more blank IP rule and saves nothing', async () => {
    const { env, cookie } = await session()
    env.LINKS = createLinksKv() as unknown as KVNamespace
    const body = new URLSearchParams()
    body.set('intent', 'create')
    body.set('mode', 'rules')
    body.append('cidr', '203.0.113.0/24')
    body.append('rule_url', A)
    body.set('add', 'rule')
    const response = await run(
      new Request(`${ORIGIN}/shorten/links/row`, {
        method: 'POST',
        headers: {
          cookie,
          origin: ORIGIN,
          'content-type': 'application/x-www-form-urlencoded',
        },
        body: body.toString(),
      }),
      env,
    )
    const html = await response.text()
    expect(response.status).toBe(200)
    expect(html.match(/name="cidr"/g)).toHaveLength(2)
    expect(await links(env).list()).toMatchObject({ keys: [] })
  })
})
