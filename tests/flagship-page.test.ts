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
const PAGE = `${ORIGIN}/shorten/flagship`
const SHELL = '<!doctype html><div id="root"></div>'

const SWITCH_CASES = [
  {
    kind: 'ab',
    forceFallback: 'true',
    flag: 'shorten-ab-fallback',
    enabled: true,
    notice: 'switched off',
  },
  {
    kind: 'ip',
    forceFallback: 'false',
    flag: 'shorten-ip-fallback',
    enabled: false,
    notice: 'switched on',
  },
]

const REFUSED_SWITCHES = [
  {
    name: 'an unknown switch',
    fields: { kind: 'geo', forceFallback: 'true' },
    origin: ORIGIN,
    status: 400,
  },
  {
    name: 'a cross-origin request',
    fields: { kind: 'ab', forceFallback: 'true' },
    origin: 'https://attacker.example',
    status: 403,
  },
]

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
  return new Request(`${PAGE}/api`, { headers: { cookie } })
}

function switchRequest(
  cookie: string,
  fields: Record<string, string>,
  origin = ORIGIN,
): Request {
  return new Request(`${PAGE}/switch`, {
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

// Runs the page handler the way the Worker does, against a Flagship mock.
function callPage(
  env: WorkerEnv,
  request: Request,
  flagship: MockAdapter = adapter(),
): Promise<Response> {
  return handleFlagshipPage(request, env, {
    adapter: asAdapter(flagship),
    homePath: '/shorten',
  })
}

async function state(
  env: WorkerEnv,
  cookie: string,
  flagship: MockAdapter = adapter(),
): Promise<SwitchesPage> {
  const response = await callPage(env, stateRequest(cookie), flagship)
  expect(response.status).toBe(200)
  return (await response.json()) as SwitchesPage
}

function forceFallbackOf(
  page: SwitchesPage,
  kind: string,
): boolean | undefined {
  return page.switches.find((row) => row.kind === kind)?.forceFallback
}

describe('routing switch page', () => {
  it('sends a visitor without a session to the token page', async () => {
    const { env } = await session()
    const response = await callPage(env, new Request(PAGE))
    expect(response.status).toBe(303)
    expect(response.headers.get('location')).toBe(
      '/auth?next=%2Fshorten%2Fflagship',
    )
  })

  it('serves the frontend shell to a signed-in visitor', async () => {
    const { env, cookie } = await session()
    const response = await callPage(
      env,
      new Request(PAGE, { headers: { cookie } }),
    )
    expect(response.status).toBe(200)
    expect(await response.text()).toBe(SHELL)
  })

  it('lists both switches on when no switch flags exist', async () => {
    const { env, cookie } = await session()
    const page = await state(env, cookie)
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
    expect(forceFallbackOf(page, 'ab')).toBe(true)
    expect(forceFallbackOf(page, 'ip')).toBe(false)
  })

  it('requires a session for the switch state API', async () => {
    const { env } = await session()
    const response = await callPage(env, new Request(`${PAGE}/api`))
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

  it.each(SWITCH_CASES)(
    'switches $kind links by setting their fallback flag to $enabled',
    async ({ kind, forceFallback, flag, enabled, notice }) => {
      const { env, cookie } = await session()
      const flagship = adapter()
      const response = await callPage(
        env,
        switchRequest(cookie, { kind, forceFallback }),
        flagship,
      )
      expect(response.status).toBe(200)
      const result = (await response.json()) as SwitchResult
      expect(result.notice).toContain(notice)
      expect(flagship.upsertProviderFlag).toHaveBeenCalledWith(
        flag,
        expect.objectContaining({ key: flag, enabled }),
      )
    },
  )

  it.each(REFUSED_SWITCHES)(
    'refuses $name without touching Flagship',
    async ({ fields, origin, status }) => {
      const { env, cookie } = await session()
      const flagship = adapter()
      const response = await callPage(
        env,
        switchRequest(cookie, fields, origin),
        flagship,
      )
      expect(response.status).toBe(status)
      expect(flagship.upsertProviderFlag).not.toHaveBeenCalled()
    },
  )

  it('returns the Flagship error status when the write fails', async () => {
    const { env, cookie } = await session()
    const flagship = adapter({
      upsertProviderFlag: vi
        .fn()
        .mockRejectedValue(
          new FlagshipManagementError('Flagship refused', 409),
        ),
    })
    const response = await callPage(
      env,
      switchRequest(cookie, { kind: 'ab', forceFallback: 'true' }),
      flagship,
    )
    expect(response.status).toBe(409)
    expect(((await response.json()) as ApiError).error).toBe('Flagship refused')
  })
})
