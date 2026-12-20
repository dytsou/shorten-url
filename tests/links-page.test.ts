import { describe, expect, it } from 'vitest'
import { handleLinksPage } from '../src/features/links/handler/index.ts'
import type {
  ApiError,
  LinkDeleteResult,
  LinksPage,
  LinkToggleResult,
} from '../src/shared/api-contract.ts'
import { sha512Hex } from '../src/shared/crypto.ts'
import { encodeSplitValue } from '../src/shared/link/index.ts'
import { createRuntimeConfig } from '../src/shared/runtime-config.ts'
import type { WorkerEnv } from '../src/shared/types.ts'
import { createLinksKv, type LinksKv } from './mocks/links-kv.ts'
import { createAuthEnv, mintToken } from './mocks/pattern-tokens.ts'

const ORIGIN = 'https://short.example'
const worker = createRuntimeConfig({}).worker
const A = 'https://a.example/'
const B = 'https://b.example/'
const SHELL = '<!doctype html><div id="root"></div>'

function shell(): { fetch: () => Promise<Response> } {
  return {
    fetch: () =>
      Promise.resolve(
        new Response(SHELL, {
          headers: { 'content-type': 'text/html;charset=UTF-8' },
        }),
      ),
  }
}

async function session(
  initial: Record<string, string> = {},
): Promise<{ env: WorkerEnv; cookie: string }> {
  const env = {
    ...createAuthEnv(),
    ASSETS: shell(),
    LINKS: createLinksKv(initial) as unknown as KVNamespace,
  } as unknown as WorkerEnv
  const token = await mintToken(env, 'member')
  return { env, cookie: `shorten_url_pat=${token}` }
}

function links(env: WorkerEnv): LinksKv {
  return env.LINKS as LinksKv
}

function run(request: Request, env: WorkerEnv): Promise<Response> {
  return handleLinksPage(request, env, { homePath: '/shorten', worker })
}

function listRequest(cookie: string, query = ''): Request {
  return new Request(`${ORIGIN}/shorten/links/api${query}`, {
    headers: { cookie },
  })
}

function actionRequest(
  cookie: string,
  path: 'toggle' | 'delete',
  fields: Array<[string, string]>,
  origin = ORIGIN,
): Request {
  const body = new URLSearchParams()
  for (const [name, value] of fields) body.append(name, value)
  return new Request(`${ORIGIN}/shorten/links/${path}`, {
    method: 'POST',
    headers: {
      cookie,
      origin,
      accept: 'application/json',
      'content-type': 'application/x-www-form-urlencoded',
    },
    body: body.toString(),
  })
}

async function listPage(
  env: WorkerEnv,
  cookie: string,
  query = '',
): Promise<LinksPage> {
  const response = await run(listRequest(cookie, query), env)
  expect(response.status).toBe(200)
  return (await response.json()) as LinksPage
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

function plain(count: number): Record<string, string> {
  const initial: Record<string, string> = {}
  for (let i = 0; i < count; i += 1) {
    initial[`k${String(i).padStart(2, '0')}`] = A
  }
  return initial
}

const keysOf = (page: LinksPage): string[] => page.rows.map((row) => row.key)

describe('links page shell', () => {
  it('sends a visitor without a session to the token page', async () => {
    const { env } = await session()
    const response = await run(new Request(`${ORIGIN}/shorten/links`), env)
    expect(response.status).toBe(303)
    expect(response.headers.get('location')).toBe(
      '/auth?next=%2Fshorten%2Flinks',
    )
  })

  it('serves the frontend shell to a signed-in visitor', async () => {
    const { env, cookie } = await session()
    const response = await run(
      new Request(`${ORIGIN}/shorten/links`, { headers: { cookie } }),
      env,
    )
    expect(response.status).toBe(200)
    expect(await response.text()).toBe(SHELL)
  })
})

describe('links list API', () => {
  it('requires a session', async () => {
    const { env } = await session()
    const response = await run(listRequest(''), env)
    expect(response.status).toBe(401)
    expect(((await response.json()) as ApiError).error).toContain('Sign in')
  })

  it('returns every stored value and never a reverse-index hash key', async () => {
    const hash = sha512Hex(A)
    const { env, cookie } = await session({
      promo: A,
      campaign: encodeSplitValue(
        [{ url: A, weight: 50, enabled: true }],
        true,
        B,
      ),
      [hash]: 'promo',
    })
    const page = await listPage(env, cookie)
    expect(keysOf(page).sort()).toEqual(['campaign', 'promo'])
    expect(page.rows.find((row) => row.key === 'promo')?.value).toBe(A)
    expect(page.rows.find((row) => row.key === 'campaign')?.value).toContain(
      'split',
    )
    expect(JSON.stringify(page)).not.toContain(hash)
    expect(page.pageNumber).toBe(1)
    expect(page.previousQuery).toBeNull()
    expect(page.nextQuery).toBeNull()
  })

  it('lets the browser keep a plain list for a minute', async () => {
    const { env, cookie } = await session({ promo: A })
    const response = await run(listRequest(cookie), env)
    expect(response.headers.get('cache-control')).toBe('private, max-age=60')
  })

  it('pages through every short link once, skipping hash keys', async () => {
    const { env, cookie } = await session(seeded(30))
    const seen: string[] = []
    let query: string | null = ''
    let pages = 0
    while (query !== null) {
      const page = await listPage(env, cookie, query)
      seen.push(...keysOf(page))
      query = page.nextQuery
      pages += 1
      expect(pages).toBeLessThan(10)
    }
    expect(pages).toBe(2)
    expect(seen).toEqual(
      Array.from({ length: 30 }, (_, i) => `k${String(i).padStart(2, '0')}`),
    )
  })

  it('goes back to the previous page', async () => {
    const { env, cookie } = await session(seeded(30))
    const first = await listPage(env, cookie)
    const second = await listPage(env, cookie, first.nextQuery ?? '')
    expect(second.pageNumber).toBe(2)
    const back = await listPage(env, cookie, second.previousQuery ?? '')
    expect(back.pageNumber).toBe(1)
    expect(keysOf(back)).toEqual(keysOf(first))
    expect(back.previousQuery).toBeNull()
  })

  it('searches by key prefix without reading the rest', async () => {
    const { env, cookie } = await session(seeded(30))
    const page = await listPage(env, cookie, '?q=k1')
    expect(keysOf(page)).toEqual([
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
  })

  it('returns no rows when nothing matches the search', async () => {
    const { env, cookie } = await session(seeded(3))
    const page = await listPage(env, cookie, '?q=zzz')
    expect(page.rows).toEqual([])
  })

  it('never lists a hash key, even when the search matches its start', async () => {
    const hash = sha512Hex(A)
    const { env, cookie } = await session({ promo: A, [hash]: 'promo' })
    const page = await listPage(env, cookie, `?q=${hash.slice(0, 6)}`)
    expect(page.rows).toEqual([])
  })
})

describe('link actions', () => {
  it('no longer creates or saves links from this page', async () => {
    const { env, cookie } = await session()
    const body = new URLSearchParams({ key: 'new', url: A, mode: 'single' })
    const response = await run(
      new Request(`${ORIGIN}/shorten/links/save`, {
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
    expect(response.status).toBe(404)
    expect(await links(env).get('new')).toBeNull()
  })

  it('disables a plain link as an envelope, then enables it back to a plain URL', async () => {
    const { env, cookie } = await session({ promo: A })
    const off = (await (
      await run(actionRequest(cookie, 'toggle', [['key', 'promo']]), env)
    ).json()) as LinkToggleResult
    expect(off).toEqual({ key: 'promo', enabled: false })
    expect(JSON.parse((await links(env).get('promo')) as string)).toMatchObject(
      {
        kind: 'single',
        url: A,
        enabled: false,
      },
    )
    const on = (await (
      await run(actionRequest(cookie, 'toggle', [['key', 'promo']]), env)
    ).json()) as LinkToggleResult
    expect(on).toEqual({ key: 'promo', enabled: true })
    expect(await links(env).get('promo')).toBe(A)
  })

  it('disables an A/B split without touching its destinations', async () => {
    const split = encodeSplitValue(
      [{ url: A, weight: 50, enabled: true }],
      true,
      B,
    )
    const { env, cookie } = await session({ campaign: split })
    await run(actionRequest(cookie, 'toggle', [['key', 'campaign']]), env)
    expect(
      JSON.parse((await links(env).get('campaign')) as string),
    ).toMatchObject({
      kind: 'split',
      enabled: false,
      fallback: B,
    })
  })

  it('answers 404 when toggling a link that is gone', async () => {
    const { env, cookie } = await session({})
    const response = await run(
      actionRequest(cookie, 'toggle', [['key', 'missing']]),
      env,
    )
    expect(response.status).toBe(404)
    expect(((await response.json()) as ApiError).error).toBeTruthy()
  })

  it('refuses a cross-origin toggle even with a valid session', async () => {
    const { env, cookie } = await session({ promo: A })
    const response = await run(
      actionRequest(
        cookie,
        'toggle',
        [['key', 'promo']],
        'https://attacker.example',
      ),
      env,
    )
    expect(response.status).toBe(403)
    expect(await links(env).get('promo')).toBe(A)
  })

  it('deletes a link and releases its reverse index', async () => {
    const hash = sha512Hex(A)
    const { env, cookie } = await session({ promo: A, [hash]: 'promo' })
    const response = await run(
      actionRequest(cookie, 'delete', [['key', 'promo']]),
      env,
    )
    expect(response.status).toBe(200)
    expect(await response.json()).toEqual({ key: 'promo', previousQuery: null })
    expect(await links(env).get('promo')).toBeNull()
    expect(await links(env).get(hash)).toBeNull()
  })

  it('answers 404 when deleting a link that is already gone', async () => {
    const { env, cookie } = await session({})
    const response = await run(
      actionRequest(cookie, 'delete', [['key', 'missing']]),
      env,
    )
    expect(response.status).toBe(404)
  })

  it('keeps the page when other links remain on it', async () => {
    const { env, cookie } = await session(plain(25))
    const response = await run(
      actionRequest(cookie, 'delete', [
        ['key', 'k20'],
        ['cursor', '20'],
        ['back', ''],
      ]),
      env,
    )
    const body = (await response.json()) as LinkDeleteResult
    expect(body.previousQuery).toBeNull()
    expect(await links(env).get('k20')).toBeNull()
  })

  it('points to the previous page when the last link on a page is deleted', async () => {
    const { env, cookie } = await session(plain(21))
    const response = await run(
      actionRequest(cookie, 'delete', [
        ['key', 'k20'],
        ['cursor', '20'],
        ['back', ''],
      ]),
      env,
    )
    const body = (await response.json()) as LinkDeleteResult
    // The first page has an empty query, which is still a page to go to.
    expect(body).toEqual({ key: 'k20', previousQuery: '' })
  })

  it('keeps the search when it points back to a page', async () => {
    const { env, cookie } = await session(plain(21))
    const response = await run(
      actionRequest(cookie, 'delete', [
        ['key', 'k20'],
        ['q', 'k'],
        ['cursor', '20'],
        ['back', ''],
      ]),
      env,
    )
    const body = (await response.json()) as LinkDeleteResult
    expect(body.previousQuery).toBe('?q=k')
  })
})
