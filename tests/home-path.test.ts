import { describe, expect, it } from 'vitest'
import type { WorkerEnv } from '../src/lib/types.ts'
import { createWorkerHandler } from '../src/lib/worker-handler/index.ts'
import { createWorkerEnvironment } from './mocks/cloudflare-workers.ts'
import { createLinksKv } from './mocks/links-kv.ts'
import {
  bearerHeaders,
  createAuthEnv,
  mintToken,
} from './mocks/pattern-tokens.ts'

const A = 'https://a.example/'

async function setup(overrides: Partial<WorkerEnv> = {}) {
  const env = createWorkerEnvironment({
    links: createLinksKv({ shorten: A }),
    ...createAuthEnv(),
    ...overrides,
  })
  const token = await mintToken(env, 'member')
  return { env, worker: createWorkerHandler({}), headers: bearerHeaders(token) }
}

function post(path: string, headers: Record<string, string>): Request {
  return new Request(`https://short.example${path}`, {
    method: 'POST',
    headers: { ...headers, 'content-type': 'application/json' },
    body: JSON.stringify({ url: A }),
  })
}

describe('home path decides the shortening API path', () => {
  it('accepts POST / when the UI lives at the root', async () => {
    const { env, worker, headers } = await setup()
    expect((await worker(post('/', headers), env)).status).toBe(201)
    expect((await worker(post('/shorten', headers), env)).status).toBe(404)
  })

  it('accepts only POST /shorten when FRONTEND_HOME_PATH is /shorten', async () => {
    const { env, worker, headers } = await setup({
      FRONTEND_HOME_PATH: '/shorten',
    })
    expect((await worker(post('/shorten', headers), env)).status).toBe(201)
    expect((await worker(post('/', headers), env)).status).toBe(404)
  })

  it('accepts shortening only at SHORTEN_API_PATH when it is set', async () => {
    const { env, worker, headers } = await setup({
      SHORTEN_API_PATH: '/create',
    })
    expect((await worker(post('/create', headers), env)).status).toBe(201)
    expect((await worker(post('/', headers), env)).status).toBe(404)
  })

  it('keeps /shorten as a short key only when it is not the configured home path', async () => {
    const root = await setup()
    const redirect = await root.worker(
      new Request('https://short.example/shorten'),
      root.env,
    )
    expect(redirect.headers.get('location')).toBe(A)

    const production = await setup({ FRONTEND_HOME_PATH: '/shorten' })
    const reserved = await production.worker(
      new Request('https://short.example/shorten/missing'),
      production.env,
    )
    expect(reserved.status).toBe(404)
  })
})
