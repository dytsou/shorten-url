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
    // Both admin pages stay light, whatever the visitor's system theme is.
    expect(html).not.toContain('prefers-color-scheme')
    expect(html).toMatch(/color-scheme:\s*light/)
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

describe('pagination, search, and caching on the list page', () => {
  function listRequest(cookie: string, path: string): Request {
    return new Request(`${ORIGIN}${path}`, { headers: { cookie } })
  }

  function linkHref(html: string, label: string): string | null {
    const match = new RegExp(`<a href="([^"]*)">${label}`).exec(html)
    return match?.[1]?.replaceAll('&amp;', '&') ?? null
  }

  function keysOnPage(html: string): string[] {
    return [...html.matchAll(/<td>\s*<a href="\/([^"]+)">/g)].map(
      (match) => match[1] ?? '',
    )
  }

  function seeded(count: number): Record<string, string> {
    const initial: Record<string, string> = {}
    for (let i = 0; i < count; i += 1) {
      const key = `k${String(i).padStart(2, '0')}`
      initial[key] = A
      // Reverse-index hash keys sit between the short keys, as they do in KV.
      initial[sha512Hex(`${A}${i}`)] = key
    }
    return initial
  }

  it('pages through every short link once, skipping hash keys', async () => {
    const { env, cookie } = await session()
    env.LINKS = createLinksKv(seeded(30)) as unknown as KVNamespace
    const seen: string[] = []
    let href: string | null = '/shorten/links'
    let pages = 0
    while (href) {
      const html = await (await run(listRequest(cookie, href), env)).text()
      seen.push(...keysOnPage(html))
      href = linkHref(html, 'Next →')
      pages += 1
      expect(pages).toBeLessThan(10)
    }
    expect(pages).toBe(2)
    expect(seen).toEqual(
      Array.from({ length: 30 }, (_, i) => `k${String(i).padStart(2, '0')}`),
    )
  })

  it('goes back to the previous page with Previous', async () => {
    const { env, cookie } = await session()
    env.LINKS = createLinksKv(seeded(30)) as unknown as KVNamespace
    const first = await (
      await run(listRequest(cookie, '/shorten/links'), env)
    ).text()
    const second = await (
      await run(listRequest(cookie, linkHref(first, 'Next →') ?? ''), env)
    ).text()
    expect(second).toContain('Page 2')
    const back = await (
      await run(listRequest(cookie, linkHref(second, '← Previous') ?? ''), env)
    ).text()
    expect(back).toContain('Page 1')
    expect(keysOnPage(back)).toEqual(keysOnPage(first))
    expect(linkHref(back, '← Previous')).toBeNull()
  })

  it('searches by key prefix without loading the rest', async () => {
    const { env, cookie } = await session()
    env.LINKS = createLinksKv(seeded(30)) as unknown as KVNamespace
    const html = await (
      await run(listRequest(cookie, '/shorten/links?q=k1'), env)
    ).text()
    expect(keysOnPage(html)).toEqual([
      'k10',
      'k11',
      'k12',
      'k13',
      'k14',
      'k15',
      'k16',
      'k17',
      'k18',
      'k19',
    ])
    expect(html).toContain('value="k1"')
    expect(html).toContain('>Clear</a>')
  })

  it('says so when no link matches the search', async () => {
    const { env, cookie } = await session()
    env.LINKS = createLinksKv(seeded(3)) as unknown as KVNamespace
    const html = await (
      await run(listRequest(cookie, '/shorten/links?q=zzz'), env)
    ).text()
    expect(html).toContain('No links match this search.')
  })

  it('never shows a hash key, even when the search matches its start', async () => {
    const { env, cookie } = await session()
    const hash = sha512Hex(A)
    env.LINKS = createLinksKv({
      promo: A,
      [hash]: 'promo',
    }) as unknown as KVNamespace
    const html = await (
      await run(
        listRequest(cookie, `/shorten/links?q=${hash.slice(0, 6)}`),
        env,
      )
    ).text()
    expect(html).not.toContain(hash)
    expect(keysOnPage(html)).toEqual([])
  })

  it('lets the browser cache a plain list page and prefetch the next one', async () => {
    const { env, cookie } = await session()
    env.LINKS = createLinksKv(seeded(30)) as unknown as KVNamespace
    const response = await run(listRequest(cookie, '/shorten/links'), env)
    expect(response.headers.get('cache-control')).toBe('private, max-age=60')
    const html = await response.text()
    expect(html).toContain('rel="prefetch"')
    expect(html).toContain('cursor=')
  })

  it('does not cache a page that shows a redirect message', async () => {
    const { env, cookie } = await session()
    env.LINKS = createLinksKv({ promo: A }) as unknown as KVNamespace
    const response = await run(
      listRequest(cookie, '/shorten/links?notice=Deleted%20/promo.'),
      env,
    )
    expect(response.headers.get('cache-control')).toBe('no-store')
  })
})

describe('links table columns and states', () => {
  it('has no Type column and tags only the non-single destinations', async () => {
    const { env, cookie } = await session()
    env.LINKS = createLinksKv({
      promo: A,
      campaign: encodeSplitValue(
        [{ url: A, weight: 50, enabled: true }],
        true,
        B,
      ),
      vip: encodeRulesValue(
        [{ cidr: '203.0.113.0/24', url: A, enabled: true }],
        B,
        true,
      ),
    }) as unknown as KVNamespace
    const html = await (
      await run(
        new Request(`${ORIGIN}/shorten/links`, { headers: { cookie } }),
        env,
      )
    ).text()
    expect(html).not.toContain('<th>Type</th>')
    expect(html.match(/A\/B split<\/span>/g)).toHaveLength(1)
    expect(html.match(/IP rules<\/span>/g)).toHaveLength(1)
    expect(html.match(/>Single</g)).toBeNull()
  })

  it('marks a disabled link row so it can be greyed out, and leaves an enabled row plain', async () => {
    const { env, cookie } = await session()
    env.LINKS = createLinksKv({ promo: A, paused: A }) as unknown as KVNamespace
    await run(post(cookie, '/shorten/links/toggle', { key: 'paused' }), env)
    const html = await (
      await run(
        new Request(`${ORIGIN}/shorten/links`, { headers: { cookie } }),
        env,
      )
    ).text()
    expect(html).toMatch(
      /<tr data-enabled="false">\s*<td>\s*<a href="\/paused">/,
    )
    expect(html).toMatch(/<tr data-enabled="true">\s*<td>\s*<a href="\/promo">/)
  })

  it('answers a background toggle with JSON and leaves the page alone', async () => {
    const { env, cookie } = await session()
    env.LINKS = createLinksKv({ promo: A }) as unknown as KVNamespace
    const response = await run(
      new Request(`${ORIGIN}/shorten/links/toggle`, {
        method: 'POST',
        headers: {
          cookie,
          origin: ORIGIN,
          accept: 'application/json',
          'content-type': 'application/x-www-form-urlencoded',
        },
        body: new URLSearchParams({ key: 'promo' }).toString(),
      }),
      env,
    )
    expect(response.status).toBe(200)
    expect(await response.json()).toEqual({ key: 'promo', enabled: false })
    expect(JSON.parse((await links(env).get('promo')) as string)).toMatchObject(
      {
        kind: 'single',
        enabled: false,
      },
    )
  })

  it('serves the background handler with the list page', async () => {
    const { env, cookie } = await session()
    env.LINKS = createLinksKv({ promo: A }) as unknown as KVNamespace
    const html = await (
      await run(
        new Request(`${ORIGIN}/shorten/links`, { headers: { cookie } }),
        env,
      )
    ).text()
    expect(html).toContain('data-toggle')
    expect(html).toContain('id="toggle-notice"')
    expect(html).toContain('id="toggle-error"')
  })
})

describe('list state across actions', () => {
  it('returns a plain redirect to the same search and page trail', async () => {
    const { env, cookie } = await session()
    env.LINKS = createLinksKv({ promo: A, paused: A }) as unknown as KVNamespace
    const body = new URLSearchParams()
    body.set('key', 'paused')
    body.set('q', 'pro')
    body.set('cursor', '20')
    body.append('back', '')
    const response = await run(
      new Request(`${ORIGIN}/shorten/links/toggle`, {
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
    expect(response.status).toBe(303)
    const location = response.headers.get('location') ?? ''
    expect(location).toContain('/shorten/links?q=pro&cursor=20')
    expect(location).toContain('notice=Disabled')
  })

  it('carries the search into every row action', async () => {
    const { env, cookie } = await session()
    env.LINKS = createLinksKv({ promo: A }) as unknown as KVNamespace
    const html = await (
      await run(
        new Request(`${ORIGIN}/shorten/links?q=pro`, { headers: { cookie } }),
        env,
      )
    ).text()
    expect(html).toMatch(/type="hidden" name="q" value="pro"/)
    expect(html).toContain('action="/shorten/links/delete"')
  })
})

describe('deleting from the list', () => {
  function seeded(count: number): Record<string, string> {
    const initial: Record<string, string> = {}
    for (let i = 0; i < count; i += 1) {
      initial[`k${String(i).padStart(2, '0')}`] = A
    }
    return initial
  }

  function deleteForm(
    cookie: string,
    fields: Array<[string, string]>,
  ): Request {
    const body = new URLSearchParams()
    for (const [name, value] of fields) body.append(name, value)
    return new Request(`${ORIGIN}/shorten/links/delete`, {
      method: 'POST',
      headers: {
        cookie,
        origin: ORIGIN,
        'content-type': 'application/x-www-form-urlencoded',
      },
      body: body.toString(),
    })
  }

  it('returns to the same page when other links remain on it', async () => {
    const { env, cookie } = await session()
    env.LINKS = createLinksKv(seeded(25)) as unknown as KVNamespace
    const response = await run(
      deleteForm(cookie, [
        ['key', 'k20'],
        ['cursor', '20'],
        ['back', ''],
      ]),
      env,
    )
    expect(response.status).toBe(303)
    const location = response.headers.get('location') ?? ''
    expect(location).toContain('cursor=20')
    expect(location).toContain('notice=Deleted')
    expect(await links(env).get('k20')).toBeNull()
  })

  it('keeps the search when a link is deleted', async () => {
    const { env, cookie } = await session()
    env.LINKS = createLinksKv(seeded(25)) as unknown as KVNamespace
    const response = await run(
      deleteForm(cookie, [
        ['key', 'k01'],
        ['q', 'k0'],
        ['cursor', ''],
      ]),
      env,
    )
    const location = response.headers.get('location') ?? ''
    expect(location).toContain('q=k0')
    expect(location).toContain('notice=Deleted')
  })

  it('goes back to the previous page when the last link on a page is deleted', async () => {
    const { env, cookie } = await session()
    env.LINKS = createLinksKv(seeded(21)) as unknown as KVNamespace
    const response = await run(
      deleteForm(cookie, [
        ['key', 'k20'],
        ['cursor', '20'],
        ['back', ''],
      ]),
      env,
    )
    expect(response.status).toBe(303)
    const location = response.headers.get('location') ?? ''
    expect(location).toMatch(/^\/shorten\/links\?notice=Deleted/)
    expect(location).not.toContain('cursor=')
    expect(await links(env).get('k20')).toBeNull()
  })

  it('stays on the first page when its only link is deleted', async () => {
    const { env, cookie } = await session()
    env.LINKS = createLinksKv({ only: A }) as unknown as KVNamespace
    const response = await run(deleteForm(cookie, [['key', 'only']]), env)
    const location = response.headers.get('location') ?? ''
    expect(location).toMatch(/^\/shorten\/links\?notice=Deleted/)
    expect(location).not.toContain('cursor=')
  })
})

describe('background delete', () => {
  function seededKeys(count: number): Record<string, string> {
    const initial: Record<string, string> = {}
    for (let i = 0; i < count; i += 1) {
      initial[`k${String(i).padStart(2, '0')}`] = A
    }
    return initial
  }

  function backgroundDelete(
    cookie: string,
    fields: Array<[string, string]>,
  ): Request {
    const body = new URLSearchParams()
    for (const [name, value] of fields) body.append(name, value)
    return new Request(`${ORIGIN}/shorten/links/delete`, {
      method: 'POST',
      headers: {
        cookie,
        origin: ORIGIN,
        accept: 'application/json',
        'content-type': 'application/x-www-form-urlencoded',
      },
      body: body.toString(),
    })
  }

  it('answers with no previous page when other links remain', async () => {
    const { env, cookie } = await session()
    env.LINKS = createLinksKv(seededKeys(25)) as unknown as KVNamespace
    const response = await run(
      backgroundDelete(cookie, [
        ['key', 'k20'],
        ['cursor', '20'],
        ['back', ''],
      ]),
      env,
    )
    expect(response.status).toBe(200)
    expect(await response.json()).toEqual({ key: 'k20', previous: null })
    expect(await links(env).get('k20')).toBeNull()
  })

  it('answers with the previous page when the last link on a page is deleted', async () => {
    const { env, cookie } = await session()
    env.LINKS = createLinksKv(seededKeys(21)) as unknown as KVNamespace
    const response = await run(
      backgroundDelete(cookie, [
        ['key', 'k20'],
        ['cursor', '20'],
        ['back', ''],
      ]),
      env,
    )
    const data = (await response.json()) as { key: string; previous: string }
    expect(data.key).toBe('k20')
    expect(data.previous).toMatch(/^\/shorten\/links\?notice=Deleted/)
    expect(data.previous).not.toContain('cursor=')
  })

  it('answers 404 for a link that is already gone', async () => {
    const { env, cookie } = await session()
    env.LINKS = createLinksKv({}) as unknown as KVNamespace
    const response = await run(
      backgroundDelete(cookie, [['key', 'missing']]),
      env,
    )
    expect(response.status).toBe(404)
  })
})

describe('destination details', () => {
  it('lists each destination kind with its weights, fallback, and default', async () => {
    const { env, cookie } = await session()
    env.LINKS = createLinksKv({
      campaign: encodeSplitValue(
        [
          { url: A, weight: 60, enabled: true },
          { url: B, weight: 20, enabled: false },
        ],
        true,
        'https://c.example/',
      ),
      vip: encodeRulesValue(
        [
          { cidr: '203.0.113.0/24', url: A, enabled: true },
          { cidr: '198.51.100.0/24', url: B, enabled: false },
        ],
        'https://default.example/',
        true,
      ),
      promo: A,
    }) as unknown as KVNamespace
    const html = await (
      await run(
        new Request(`${ORIGIN}/shorten/links`, { headers: { cookie } }),
        env,
      )
    ).text()
    expect(html).toMatch(
      /https:\/\/a\.example\/ <span class="css-[^"]+">60%<\/span>/,
    )
    expect(html).toContain('40% rest')
    expect(html).toContain('20% off')
    expect(html).toContain('203.0.113.0/24 → https://a.example/')
    expect(html).toContain('198.51.100.0/24 → https://b.example/ off')
    expect(html).toContain('everyone else →')
    expect(html).toContain('https://default.example/')
    expect(html.match(/<br\/>/g)?.length ?? 0).toBeGreaterThanOrEqual(3)
  })
})
