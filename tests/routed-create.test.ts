import { describe, expect, it } from 'vitest'
import { createWorkerHandler } from '../src/lib/app/index.ts'
import type { WorkerEnv } from '../src/lib/shared/types.ts'
import { createWorkerEnvironment } from './mocks/cloudflare-workers.ts'
import { createLinksKv } from './mocks/links-kv.ts'
import {
  bearerHeaders,
  createAuthEnv,
  mintToken,
} from './mocks/pattern-tokens.ts'

const A = 'https://a.example/'
const B = 'https://b.example/'
const FALLBACK = 'https://fallback.example/'

async function setup(): Promise<{
  env: WorkerEnv
  worker: ReturnType<typeof createWorkerHandler>
  headers: Record<string, string>
}> {
  const links = createLinksKv()
  const env = createWorkerEnvironment({ links, ...createAuthEnv() })
  const token = await mintToken(env, 'member')
  return { env, worker: createWorkerHandler({}), headers: bearerHeaders(token) }
}

function create(headers: Record<string, string>, body: unknown): Request {
  return new Request('https://short.example/', {
    method: 'POST',
    headers: { ...headers, 'content-type': 'application/json' },
    body: JSON.stringify(body),
  })
}

function visit(path: string, headers: Record<string, string> = {}): Request {
  return new Request(`https://short.example${path}`, { headers })
}

describe('creating routed short links with POST /', () => {
  it('creates an A/B split with a fallback and redirects into one destination', async () => {
    const { env, worker, headers } = await setup()
    const created = await worker(
      create(headers, {
        mode: 'ab',
        custom_slug: 'campaign',
        variants: [
          { url: A, weight: 50 },
          { url: B, weight: 50 },
        ],
        fallback: FALLBACK,
      }),
      env,
    )
    expect(created.status).toBe(201)
    expect(((await created.json()) as { short_url: string }).short_url).toBe(
      'https://short.example/campaign',
    )
    const visited = await worker(visit('/campaign'), env)
    expect([A, B]).toContain(visited.headers.get('location'))
  })

  it('accepts the string weights and turned-off rows the shortener form sends', async () => {
    const { env, worker, headers } = await setup()
    const created = await worker(
      create(headers, {
        mode: 'ab',
        custom_slug: 'form-split',
        variants: [
          { url: A, weight: '60', enabled: true },
          { url: B, weight: '20', enabled: false },
        ],
        fallback: FALLBACK,
      }),
      env,
    )
    expect(created.status).toBe(201)
    const visited = await worker(visit('/form-split'), env)
    expect([A, FALLBACK]).toContain(visited.headers.get('location'))
  })

  it('sends the share the destinations leave unused to the fallback', async () => {
    const { env, worker, headers } = await setup()
    await worker(
      create(headers, {
        mode: 'ab',
        custom_slug: 'rest',
        variants: [{ url: A, weight: 50 }],
        fallback: FALLBACK,
      }),
      env,
    )
    const seen = new Set<string | null>()
    for (let index = 0; index < 200; index += 1) {
      seen.add((await worker(visit('/rest'), env)).headers.get('location'))
    }
    expect(seen).toEqual(new Set([A, FALLBACK]))
  })

  it('gives a turned-off destination no traffic and its share to the fallback', async () => {
    const { env, worker, headers } = await setup()
    await worker(
      create(headers, {
        mode: 'ab',
        custom_slug: 'partial',
        variants: [
          { url: A, weight: 50 },
          { url: B, weight: 50, enabled: false },
        ],
        fallback: FALLBACK,
      }),
      env,
    )
    const seen = new Set<string | null>()
    for (let index = 0; index < 200; index += 1) {
      seen.add((await worker(visit('/partial'), env)).headers.get('location'))
    }
    expect(seen).toEqual(new Set([A, FALLBACK]))
  })

  it('returns 404 for a disabled A/B link even when it has a fallback', async () => {
    const { env, worker, headers } = await setup()
    await worker(
      create(headers, {
        mode: 'ab',
        custom_slug: 'paused',
        variants: [
          { url: A, weight: 50 },
          { url: B, weight: 50 },
        ],
        enabled: false,
        fallback: FALLBACK,
      }),
      env,
    )
    expect((await worker(visit('/paused'), env)).status).toBe(404)
  })

  it('returns 404 for a disabled single link', async () => {
    const { env, worker, headers } = await setup()
    const created = await worker(
      create(headers, {
        mode: 'single',
        custom_slug: 'off',
        url: A,
        enabled: false,
      }),
      env,
    )
    expect(created.status).toBe(201)
    expect((await worker(visit('/off'), env)).status).toBe(404)
  })

  it('accepts the IP rules and fallback field the shortener form sends', async () => {
    const { env, worker, headers } = await setup()
    const created = await worker(
      create(headers, {
        mode: 'ip',
        custom_slug: 'form-vip',
        rules: [
          { cidr: '203.0.113.0/24', url: A, enabled: true },
          { cidr: '198.51.100.0/24', url: B, enabled: false },
        ],
        fallback: FALLBACK,
      }),
      env,
    )
    expect(created.status).toBe(201)
    const matched = await worker(
      visit('/form-vip', { 'cf-connecting-ip': '203.0.113.9' }),
      env,
    )
    expect(matched.headers.get('location')).toBe(A)
    const off = await worker(
      visit('/form-vip', { 'cf-connecting-ip': '198.51.100.1' }),
      env,
    )
    expect(off.headers.get('location')).toBe(FALLBACK)
  })

  it('creates IP rules that match by address and fall back for everyone else', async () => {
    const { env, worker, headers } = await setup()
    const created = await worker(
      create(headers, {
        mode: 'ip',
        custom_slug: 'vip',
        rules: [{ cidr: '203.0.113.0/24', url: 'https://vip.example/' }],
        url: FALLBACK,
      }),
      env,
    )
    expect(created.status).toBe(201)
    const matched = await worker(
      visit('/vip', { 'cf-connecting-ip': '203.0.113.9' }),
      env,
    )
    expect(matched.headers.get('location')).toBe('https://vip.example/')
    const other = await worker(
      visit('/vip', { 'cf-connecting-ip': '198.51.100.1' }),
      env,
    )
    expect(other.headers.get('location')).toBe(FALLBACK)
  })

  it('skips a turned-off IP rule and returns 404 for a disabled IP link', async () => {
    const { env, worker, headers } = await setup()
    await worker(
      create(headers, {
        mode: 'ip',
        custom_slug: 'skip',
        rules: [
          {
            cidr: '203.0.113.0/24',
            url: 'https://vip.example/',
            enabled: false,
          },
        ],
        url: FALLBACK,
      }),
      env,
    )
    const skipped = await worker(
      visit('/skip', { 'cf-connecting-ip': '203.0.113.9' }),
      env,
    )
    expect(skipped.headers.get('location')).toBe(FALLBACK)

    await worker(
      create(headers, {
        mode: 'ip',
        custom_slug: 'closed',
        rules: [{ cidr: '203.0.113.0/24', url: 'https://vip.example/' }],
        url: FALLBACK,
        enabled: false,
      }),
      env,
    )
    expect((await worker(visit('/closed'), env)).status).toBe(404)
  })

  it.each([
    [
      'weight out of range',
      { mode: 'ab', variants: [{ url: A, weight: 0 }], fallback: FALLBACK },
    ],
    [
      'weights that total over 100',
      {
        mode: 'ab',
        variants: [
          { url: A, weight: 60 },
          { url: B, weight: 50 },
        ],
        fallback: FALLBACK,
      },
    ],
    [
      'A/B split leaving weight to a missing fallback',
      { mode: 'ab', variants: [{ url: A, weight: 50 }] },
    ],
    [
      'single destination with a fallback',
      { mode: 'single', url: A, fallback: FALLBACK },
    ],
    ['unknown mode', { mode: 'geo', url: A }],
    [
      'IP rule without a range',
      { mode: 'ip', rules: [{ url: A }], url: FALLBACK },
    ],
  ])('rejects %s with 400', async (_name, body) => {
    const { env, worker, headers } = await setup()
    const response = await worker(create(headers, body), env)
    expect(response.status).toBe(400)
  })
})

describe('no limit on destinations or IP rules', () => {
  it('accepts more than four weighted destinations and more than five IP rules', async () => {
    const { env, worker, headers } = await setup()
    const variants = Array.from({ length: 6 }, (_, index) => ({
      url: `https://v${index}.example/`,
      weight: 10,
    }))
    const split = await worker(
      create(headers, {
        mode: 'ab',
        custom_slug: 'many',
        variants,
        fallback: FALLBACK,
      }),
      env,
    )
    expect(split.status).toBe(201)

    const rules = Array.from({ length: 8 }, (_, index) => ({
      cidr: `198.51.${index}.0/24`,
      url: `https://r${index}.example/`,
    }))
    const ranged = await worker(
      create(headers, { mode: 'ip', custom_slug: 'ranges', rules, url: A }),
      env,
    )
    expect(ranged.status).toBe(201)
    const matched = await worker(
      visit('/ranges', { 'cf-connecting-ip': '198.51.5.9' }),
      env,
    )
    expect(matched.headers.get('location')).toBe('https://r5.example/')
  })
})
