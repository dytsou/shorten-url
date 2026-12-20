import { describe, expect, it } from 'vitest'
import { createWorkerHandler } from '../src/app/index.ts'
import { createWorkerEnvironment } from './mocks/cloudflare-workers.ts'
import { createLinksKv } from './mocks/links-kv.ts'
import {
  bearerHeaders,
  createAuthEnv,
  mintToken,
} from './mocks/pattern-tokens.ts'

const A = 'https://a.example/'
const B = 'https://b.example/'
const VIP = 'https://vip.example/'
const FALLBACK = 'https://fallback.example/'
const EVEN_SPLIT = [
  { url: A, weight: 50 },
  { url: B, weight: 50 },
]
// Enough visits that a 50/50 split reaches both of its destinations.
const SAMPLE_VISITS = 200

// A signed-in member's view of the Worker.
type App = {
  create(body: unknown): Promise<Response>
  visit(path: string, ip?: string): Promise<Response>
}

async function setup(): Promise<App> {
  const links = createLinksKv()
  const env = createWorkerEnvironment({ links, ...createAuthEnv() })
  const token = await mintToken(env, 'member')
  const headers = bearerHeaders(token)
  const worker = createWorkerHandler({})
  return {
    create: async (body) => worker(postRequest(headers, body), env),
    visit: async (path, ip) => worker(visitRequest(path, ip), env),
  }
}

function postRequest(headers: Record<string, string>, body: unknown): Request {
  return new Request('https://short.example/', {
    method: 'POST',
    headers: { ...headers, 'content-type': 'application/json' },
    body: JSON.stringify(body),
  })
}

function visitRequest(path: string, ip?: string): Request {
  const headers: Record<string, string> = ip ? { 'cf-connecting-ip': ip } : {}
  return new Request(`https://short.example${path}`, { headers })
}

async function locationOf(
  app: App,
  path: string,
  ip?: string,
): Promise<string | null> {
  return (await app.visit(path, ip)).headers.get('location')
}

// Every location a visitor is sent to over many visits to one link.
async function locationsSeen(
  app: App,
  path: string,
): Promise<Set<string | null>> {
  const seen = new Set<string | null>()
  for (let index = 0; index < SAMPLE_VISITS; index += 1) {
    seen.add(await locationOf(app, path))
  }
  return seen
}

describe('creating routed short links with POST /', () => {
  it('creates an A/B split with a fallback and redirects into one destination', async () => {
    const app = await setup()
    const created = await app.create({
      mode: 'ab',
      custom_slug: 'campaign',
      variants: EVEN_SPLIT,
      fallback: FALLBACK,
    })
    expect(created.status).toBe(201)
    expect(((await created.json()) as { short_url: string }).short_url).toBe(
      'https://short.example/campaign',
    )
    expect([A, B]).toContain(await locationOf(app, '/campaign'))
  })

  it('accepts the string weights and turned-off rows the shortener form sends', async () => {
    const app = await setup()
    const created = await app.create({
      mode: 'ab',
      custom_slug: 'form-split',
      variants: [
        { url: A, weight: '60', enabled: true },
        { url: B, weight: '20', enabled: false },
      ],
      fallback: FALLBACK,
    })
    expect(created.status).toBe(201)
    expect([A, FALLBACK]).toContain(await locationOf(app, '/form-split'))
  })

  it('sends the share the destinations leave unused to the fallback', async () => {
    const app = await setup()
    await app.create({
      mode: 'ab',
      custom_slug: 'rest',
      variants: [{ url: A, weight: 50 }],
      fallback: FALLBACK,
    })
    expect(await locationsSeen(app, '/rest')).toEqual(new Set([A, FALLBACK]))
  })

  it('gives a turned-off destination no traffic and its share to the fallback', async () => {
    const app = await setup()
    await app.create({
      mode: 'ab',
      custom_slug: 'partial',
      variants: [
        { url: A, weight: 50 },
        { url: B, weight: 50, enabled: false },
      ],
      fallback: FALLBACK,
    })
    expect(await locationsSeen(app, '/partial')).toEqual(new Set([A, FALLBACK]))
  })

  it('returns 404 for a disabled A/B link even when it has a fallback', async () => {
    const app = await setup()
    await app.create({
      mode: 'ab',
      custom_slug: 'paused',
      variants: EVEN_SPLIT,
      enabled: false,
      fallback: FALLBACK,
    })
    expect((await app.visit('/paused')).status).toBe(404)
  })

  it('returns 404 for a disabled single link', async () => {
    const app = await setup()
    const created = await app.create({
      mode: 'single',
      custom_slug: 'off',
      url: A,
      enabled: false,
    })
    expect(created.status).toBe(201)
    expect((await app.visit('/off')).status).toBe(404)
  })

  it('accepts the IP rules and fallback field the shortener form sends', async () => {
    const app = await setup()
    const created = await app.create({
      mode: 'ip',
      custom_slug: 'form-vip',
      rules: [
        { cidr: '203.0.113.0/24', url: A, enabled: true },
        { cidr: '198.51.100.0/24', url: B, enabled: false },
      ],
      fallback: FALLBACK,
    })
    expect(created.status).toBe(201)
    expect(await locationOf(app, '/form-vip', '203.0.113.9')).toBe(A)
    expect(await locationOf(app, '/form-vip', '198.51.100.1')).toBe(FALLBACK)
  })

  it('creates IP rules that match by address and fall back for everyone else', async () => {
    const app = await setup()
    const created = await app.create({
      mode: 'ip',
      custom_slug: 'vip',
      rules: [{ cidr: '203.0.113.0/24', url: VIP }],
      url: FALLBACK,
    })
    expect(created.status).toBe(201)
    expect(await locationOf(app, '/vip', '203.0.113.9')).toBe(VIP)
    expect(await locationOf(app, '/vip', '198.51.100.1')).toBe(FALLBACK)
  })

  it('skips a turned-off IP rule and returns 404 for a disabled IP link', async () => {
    const app = await setup()
    await app.create({
      mode: 'ip',
      custom_slug: 'skip',
      rules: [{ cidr: '203.0.113.0/24', url: VIP, enabled: false }],
      url: FALLBACK,
    })
    expect(await locationOf(app, '/skip', '203.0.113.9')).toBe(FALLBACK)

    await app.create({
      mode: 'ip',
      custom_slug: 'closed',
      rules: [{ cidr: '203.0.113.0/24', url: VIP }],
      url: FALLBACK,
      enabled: false,
    })
    expect((await app.visit('/closed')).status).toBe(404)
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
    const app = await setup()
    const response = await app.create(body)
    expect(response.status).toBe(400)
  })
})

describe('no limit on destinations or IP rules', () => {
  it('accepts more than four weighted destinations and more than five IP rules', async () => {
    const app = await setup()
    const variants = Array.from({ length: 6 }, (_, index) => ({
      url: `https://v${index}.example/`,
      weight: 10,
    }))
    const split = await app.create({
      mode: 'ab',
      custom_slug: 'many',
      variants,
      fallback: FALLBACK,
    })
    expect(split.status).toBe(201)

    const rules = Array.from({ length: 8 }, (_, index) => ({
      cidr: `198.51.${index}.0/24`,
      url: `https://r${index}.example/`,
    }))
    const ranged = await app.create({
      mode: 'ip',
      custom_slug: 'ranges',
      rules,
      url: A,
    })
    expect(ranged.status).toBe(201)
    expect(await locationOf(app, '/ranges', '198.51.5.9')).toBe(
      'https://r5.example/',
    )
  })
})
