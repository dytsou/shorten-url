import { beforeAll, describe, expect, it, type Mock, vi } from 'vitest'
import type { WorkerEnv } from '../src/lib/shared/types.ts'
import {
  bearerHeaders,
  createAuthEnv,
  mintToken,
} from './mocks/pattern-tokens.ts'

type ExampleWorker = {
  fetch(request: Request, env: WorkerEnv): Promise<Response>
}
type MockEnv = WorkerEnv & {
  LINKS: { get: Mock; put: Mock }
  FLAGS: { getObjectDetails: Mock }
}

let exampleWorker: ExampleWorker
const authEnv = createAuthEnv()
let memberToken = ''

function env(): MockEnv {
  return {
    ...authEnv,
    LINKS: { get: vi.fn(), put: vi.fn() },
    FLAGS: {
      getObjectDetails: vi.fn().mockResolvedValue({
        flagKey: 'shorten-routing',
        value: { url: 'https://variant.example/shorten' },
        variant: 'sg',
        reason: 'TARGETING_MATCH',
      }),
    },
  } as unknown as MockEnv
}

function request(url: string, country = 'SG'): Request {
  const result = new Request(url, { headers: bearerHeaders(memberToken) })
  Object.defineProperty(result, 'cf', { value: { country } })
  return result
}

describe('Worker entrypoint parity', () => {
  beforeAll(async () => {
    const module = await import('../src/worker.example.ts')
    exampleWorker = module.default as unknown as ExampleWorker
    memberToken = await mintToken(authEnv, 'member')
  })

  it('routes the example root page through one Flagship evaluation', async () => {
    const workerEnv = env()
    const response = await exampleWorker.fetch(
      request('https://short.example/'),
      workerEnv,
    )
    expect(response.status).toBe(302)
    expect(response.headers.get('location')).toBe(
      'https://variant.example/shorten',
    )
    expect(workerEnv.FLAGS.getObjectDetails).toHaveBeenCalledTimes(1)
    const [flagKey, defaultValue, context] = workerEnv.FLAGS.getObjectDetails
      .mock.calls[0] as [
      string,
      unknown,
      { targetingKey: unknown; country: string },
    ]
    expect(flagKey).toBe('shorten-routing')
    expect(defaultValue).toEqual({ url: null })
    expect(context).toMatchObject({ country: 'SG' })
    expect(context.targetingKey).toEqual(expect.any(String))
    expect(response.headers.get('set-cookie')).toContain(
      String(context.targetingKey),
    )
  })

  it('routes the default control variation for visitors outside a canary', async () => {
    const workerEnv = env()
    workerEnv.FLAGS.getObjectDetails.mockResolvedValue({
      value: { url: 'https://variant.example/control' },
      variant: 'control',
      reason: 'DEFAULT',
    })

    const response = await exampleWorker.fetch(
      request('https://short.example/'),
      workerEnv,
    )

    expect(response.status).toBe(302)
    expect(response.headers.get('location')).toBe(
      'https://variant.example/control',
    )
    expect(response.headers.get('set-cookie')).toContain(
      'shorten-url-targeting-key=',
    )
  })

  it('does not evaluate redirects', async () => {
    const workerEnv = env()
    workerEnv.LINKS.get.mockResolvedValue('https://destination.example')
    const response = await exampleWorker.fetch(
      request('https://short.example/abc'),
      workerEnv,
    )
    expect(response.status).toBe(302)
    expect(response.headers.get('location')).toBe(
      'https://destination.example/',
    )
    expect(workerEnv.FLAGS.getObjectDetails).not.toHaveBeenCalled()
  })

  it('sends anonymous visitors to the PAT login page before any Flagship evaluation', async () => {
    const workerEnv = env()
    const response = await exampleWorker.fetch(
      new Request('https://short.example/'),
      workerEnv,
    )
    expect(response.status).toBe(302)
    expect(response.headers.get('location')).toBe(
      'https://short.example/auth?next=%2F',
    )
    expect(workerEnv.FLAGS.getObjectDetails).not.toHaveBeenCalled()
  })
})
