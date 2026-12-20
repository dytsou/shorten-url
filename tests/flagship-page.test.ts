import { describe, expect, it, vi } from 'vitest'
import type { FlagshipAdapter } from '../src/features/flagship/service/index.ts'
import { FlagshipManagementError } from '../src/features/flagship/service/index.ts'
import { handleFlagshipPage } from '../src/features/routing-switches/handler/page.ts'
import type {
  ApiError,
  SwitchesPage,
  SwitchResult,
} from '../src/shared/api-contract.ts'
import type { WorkerEnv } from '../src/shared/types.ts'
import { createAuthEnv, mintToken } from './mocks/pattern-tokens.ts'

const ORIGIN = 'https://short.example'
const SHELL = '<!doctype html><div id="root"></div>'

type MockAdapter = {
  listFlags: ReturnType<typeof vi.fn>
  upsertProviderFlag: ReturnType<typeof vi.fn>
}

function adapter(overrides: Partial<MockAdapter> = {}): MockAdapter {
  return {
    listFlags: vi.fn().mockResolvedValue([]),
    upsertProviderFlag: vi.fn().mockResolvedValue({}),
    ...overrides,
  }
}

function asAdapter(mock: MockAdapter): FlagshipAdapter {
  return mock as unknown as FlagshipAdapter
}

async function session(): Promise<{ env: WorkerEnv; cookie: string }> {
  const env = {
    ...createAuthEnv(),
    ASSETS: {
      fetch: () =>
        Promise.resolve(
          new Response(SHELL, {
            headers: { 'content-type': 'text/html;charset=UTF-8' },
          }),
        ),
    },
  } as unknown as WorkerEnv
  const token = await mintToken(env, 'member')
  return { env, cookie: `shorten_url_pat=${token}` }
}

function stateRequest(cookie: string): Request {
  return new Request(`${ORIGIN}/shorten/flagship/api`, { headers: { cookie } })
}

function switchRequest(
  cookie: string,
  fields: Record<string, string>,
  origin = ORIGIN,
): Request {
  return new Request(`${ORIGIN}/shorten/flagship/switch`, {
    method: 'POST',
    headers: {
      cookie,
      origin,
      accept: 'application/json',
      'content-type': 'application/x-www-form-urlencoded',
    },
    body: new URLSearchParams(fields).toString(),
  })
}

async function state(
  env: WorkerEnv,
  cookie: string,
  flagship: MockAdapter,
): Promise<SwitchesPage> {
  const response = await handleFlagshipPage(stateRequest(cookie), env, {
    adapter: asAdapter(flagship),
    homePath: '/shorten',
  })
  expect(response.status).toBe(200)
  return (await response.json()) as SwitchesPage
}

describe('routing switch page', () => {
  it('sends a visitor without a session to the token page', async () => {
    const { env } = await session()
    const response = await handleFlagshipPage(
      new Request(`${ORIGIN}/shorten/flagship`),
      env,
      { adapter: asAdapter(adapter()), homePath: '/shorten' },
    )
    expect(response.status).toBe(303)
    expect(response.headers.get('location')).toBe(
      '/auth?next=%2Fshorten%2Fflagship',
    )
  })

  it('serves the frontend shell to a signed-in visitor', async () => {
    const { env, cookie } = await session()
    const response = await handleFlagshipPage(
      new Request(`${ORIGIN}/shorten/flagship`, { headers: { cookie } }),
      env,
      { adapter: asAdapter(adapter()), homePath: '/shorten' },
    )
    expect(response.status).toBe(200)
    expect(await response.text()).toBe(SHELL)
  })

  it('lists both switches on when no switch flags exist', async () => {
    const { env, cookie } = await session()
    const page = await state(env, cookie, adapter())
    expect(page.loadError).toBe('')
    expect(page.switches.map((row) => [row.kind, row.forceFallback])).toEqual([
      ['ab', false],
      ['ip', false],
    ])
    expect(page.switches[0]?.label).toBe('A/B test links')
    expect(page.switches[1]?.label).toBe('IP routing links')
  })

  it('reports a switch as off when its Flagship flag is enabled', async () => {
    const { env, cookie } = await session()
    const page = await state(
      env,
      cookie,
      adapter({
        listFlags: vi
          .fn()
          .mockResolvedValue([{ key: 'shorten-ab-fallback', enabled: true }]),
      }),
    )
    expect(page.switches.find((row) => row.kind === 'ab')?.forceFallback).toBe(
      true,
    )
    expect(page.switches.find((row) => row.kind === 'ip')?.forceFallback).toBe(
      false,
    )
  })

  it('requires a session for the switch state API', async () => {
    const { env } = await session()
    const response = await handleFlagshipPage(
      new Request(`${ORIGIN}/shorten/flagship/api`),
      env,
      { adapter: asAdapter(adapter()), homePath: '/shorten' },
    )
    expect(response.status).toBe(401)
    expect(((await response.json()) as ApiError).error).toContain('Sign in')
  })

  it('keeps every switch listed and reports the error when Flagship cannot be reached', async () => {
    const { env, cookie } = await session()
    const page = await state(
      env,
      cookie,
      adapter({
        listFlags: vi
          .fn()
          .mockRejectedValue(
            new FlagshipManagementError('Flagship is down', 502),
          ),
      }),
    )
    expect(page.loadError).toBe('Flagship is down')
    expect(page.switches).toHaveLength(2)
  })

  it('switches A/B test links off by enabling their fallback flag', async () => {
    const { env, cookie } = await session()
    const flagship = adapter()
    const response = await handleFlagshipPage(
      switchRequest(cookie, { kind: 'ab', forceFallback: 'true' }),
      env,
      { adapter: asAdapter(flagship), homePath: '/shorten' },
    )
    expect(response.status).toBe(200)
    const result = (await response.json()) as SwitchResult
    expect(result.notice).toContain('switched off')
    expect(flagship.upsertProviderFlag).toHaveBeenCalledWith(
      'shorten-ab-fallback',
      expect.objectContaining({ key: 'shorten-ab-fallback', enabled: true }),
    )
  })

  it('switches IP routing links back on by disabling their fallback flag', async () => {
    const { env, cookie } = await session()
    const flagship = adapter()
    const response = await handleFlagshipPage(
      switchRequest(cookie, { kind: 'ip', forceFallback: 'false' }),
      env,
      { adapter: asAdapter(flagship), homePath: '/shorten' },
    )
    const result = (await response.json()) as SwitchResult
    expect(result.notice).toContain('switched on')
    expect(flagship.upsertProviderFlag).toHaveBeenCalledWith(
      'shorten-ip-fallback',
      expect.objectContaining({ key: 'shorten-ip-fallback', enabled: false }),
    )
  })

  it('rejects an unknown switch without touching Flagship', async () => {
    const { env, cookie } = await session()
    const flagship = adapter()
    const response = await handleFlagshipPage(
      switchRequest(cookie, { kind: 'geo', forceFallback: 'true' }),
      env,
      { adapter: asAdapter(flagship), homePath: '/shorten' },
    )
    expect(response.status).toBe(400)
    expect(flagship.upsertProviderFlag).not.toHaveBeenCalled()
  })

  it('refuses a cross-origin switch even with a valid session', async () => {
    const { env, cookie } = await session()
    const flagship = adapter()
    const response = await handleFlagshipPage(
      switchRequest(
        cookie,
        { kind: 'ab', forceFallback: 'true' },
        'https://attacker.example',
      ),
      env,
      { adapter: asAdapter(flagship), homePath: '/shorten' },
    )
    expect(response.status).toBe(403)
    expect(flagship.upsertProviderFlag).not.toHaveBeenCalled()
  })

  it('returns the Flagship error status when the write fails', async () => {
    const { env, cookie } = await session()
    const flagship = adapter({
      upsertProviderFlag: vi
        .fn()
        .mockRejectedValue(
          new FlagshipManagementError('Flagship refused', 409),
        ),
    })
    const response = await handleFlagshipPage(
      switchRequest(cookie, { kind: 'ab', forceFallback: 'true' }),
      env,
      { adapter: asAdapter(flagship), homePath: '/shorten' },
    )
    expect(response.status).toBe(409)
    expect(((await response.json()) as ApiError).error).toBe('Flagship refused')
  })
})
