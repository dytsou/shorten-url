import { describe, expect, it, vi } from 'vitest'
import { createWorkerHandler } from '../src/lib/app/index.ts'
import {
  encodeRulesValue,
  encodeSplitValue,
} from '../src/lib/features/links/domain/index.ts'
import type { WorkerEnv } from '../src/lib/shared/types.ts'
import { createWorkerEnvironment } from './mocks/cloudflare-workers.ts'
import { createLinksKv } from './mocks/links-kv.ts'

const A = 'https://a.example/'
const B = 'https://b.example/'
const FALLBACK = 'https://fallback.example/'

function setup({ forced = {} }: { forced?: Record<string, boolean> } = {}): {
  env: WorkerEnv
  worker: ReturnType<typeof createWorkerHandler>
} {
  const links = createLinksKv({
    single: A,
    campaign: encodeSplitValue(
      [
        { url: A, weight: 50, enabled: true },
        { url: B, weight: 50, enabled: true },
      ],
      true,
      FALLBACK,
    ),
    paused: encodeSplitValue(
      [{ url: A, weight: 50, enabled: true }],
      false,
      FALLBACK,
    ),
    vip: encodeRulesValue(
      [{ cidr: '203.0.113.0/24', url: 'https://vip.example/', enabled: true }],
      FALLBACK,
    ),
  })
  const flags = {
    getObjectDetails: vi.fn(async (key: string) => ({
      value: { forceFallback: forced[key] === true },
      reason: 'TARGETING_MATCH',
    })),
  }
  return {
    env: createWorkerEnvironment({ links, flags }),
    worker: createWorkerHandler({}),
  }
}

function get(path: string, headers: Record<string, string> = {}): Request {
  return new Request(`https://short.example${path}`, { headers })
}

describe('routing switches on redirects', () => {
  it('sends every A/B visitor to the fallback while the A/B switch is off', async () => {
    const { env, worker } = setup({ forced: { 'shorten-ab-fallback': true } })
    const seen = new Set<string | null>()
    for (let index = 0; index < 50; index += 1) {
      const response = await worker(get('/campaign'), env)
      expect(response.status).toBe(302)
      expect(response.headers.get('set-cookie')).toBeNull()
      seen.add(response.headers.get('location'))
    }
    expect(seen).toEqual(new Set([FALLBACK]))
  })

  it('sends every IP visitor to the fallback while the IP switch is off', async () => {
    const { env, worker } = setup({ forced: { 'shorten-ip-fallback': true } })
    const matched = await worker(
      get('/vip', { 'cf-connecting-ip': '203.0.113.9' }),
      env,
    )
    expect(matched.headers.get('location')).toBe(FALLBACK)
  })

  it('keeps A/B and IP routing as configured while the switches are on', async () => {
    const { env, worker } = setup()
    const seen = new Set<string | null>()
    for (let index = 0; index < 100; index += 1) {
      seen.add((await worker(get('/campaign'), env)).headers.get('location'))
    }
    expect(seen).toEqual(new Set([A, B]))
    const matched = await worker(
      get('/vip', { 'cf-connecting-ip': '203.0.113.9' }),
      env,
    )
    expect(matched.headers.get('location')).toBe('https://vip.example/')
  })

  it('leaves single links alone while both switches are off', async () => {
    const { env, worker } = setup({
      forced: { 'shorten-ab-fallback': true, 'shorten-ip-fallback': true },
    })
    expect((await worker(get('/single'), env)).headers.get('location')).toBe(A)
  })

  it('still returns 404 for a disabled link while a switch is off', async () => {
    const { env, worker } = setup({ forced: { 'shorten-ab-fallback': true } })
    expect((await worker(get('/paused'), env)).status).toBe(404)
  })
})
