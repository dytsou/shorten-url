import { z } from 'zod'
import {
  authorizeRequest,
  type Grant,
  LOGIN_PATH,
  rejectUnauthorized,
} from '../../../middleware/auth.ts'
import type {
  ApiError,
  SwitchesPage,
  SwitchRecord,
  SwitchResult,
} from '../../../shared/api-contract.ts'
import { seeOther } from '../../../shared/http.ts'
import { flagshipPagePath } from '../../../shared/paths.ts'
import type { WorkerEnv } from '../../../shared/types.ts'
import { fetchFrontendAsset } from '../../assets/service/assets.ts'
import {
  isSwitchKind,
  ROUTING_SWITCHES,
  SWITCH_KINDS,
} from '../domain/switches.ts'
import {
  type SwitchFlagStore,
  switchIsForcedToFallback,
  switchProviderFlag,
} from '../service/switches.ts'

export const READ_GRANT: Grant = { method: 'GET', path: '/settings/api/flags' }

export const SWITCH_GRANT: Grant = {
  method: 'POST',
  path: '/settings/api/routing-switch',
}

export function messageFor(error: unknown): string {
  return error instanceof Error && error.message
    ? error.message
    : 'Flagship request failed'
}

export function statusFor(error: unknown): number {
  const status = (error as { status?: unknown } | null)?.status
  return Number.isInteger(status) ? (status as number) : 502
}

function json<T>(body: T, status = 200): Response {
  return Response.json(body, {
    status,
    headers: { 'cache-control': 'no-store' },
  })
}

// The switch state as the page shows it. A failed Flagship read still returns
// every switch, with the error text next to them.
export async function loadSwitches(
  adapter: SwitchFlagStore,
): Promise<SwitchesPage> {
  let providerFlags: unknown[] = []
  let loadError = ''
  try {
    const flags = await adapter.listFlags()
    providerFlags = Array.isArray(flags) ? flags : []
  } catch (error) {
    loadError = messageFor(error)
  }
  const switches: SwitchRecord[] = SWITCH_KINDS.map((kind) => ({
    kind,
    label: ROUTING_SWITCHES[kind].label,
    summary: ROUTING_SWITCHES[kind].summary,
    forceFallback: switchIsForcedToFallback(providerFlags, kind),
  }))
  const page: SwitchesPage = { switches, loadError }
  return page
}

export async function handleFlagshipPage(
  request: Request,
  env: WorkerEnv,
  { adapter, homePath = '/' }: { adapter: SwitchFlagStore; homePath?: string },
): Promise<Response> {
  const url = new URL(request.url)
  const path = url.pathname
  const page = flagshipPagePath(homePath)
  const isRead = request.method === 'GET' || request.method === 'HEAD'

  if (path === page && isRead) {
    // The page is the frontend shell. Its switches come from the API below.
    const auth = await authorizeRequest(request, env, READ_GRANT)
    if (!auth.ok) {
      return seeOther(`${LOGIN_PATH}?next=${encodeURIComponent(page)}`)
    }
    return fetchFrontendAsset(env, request, '/')
  }
  if (path === `${page}/api` && isRead) {
    const auth = await authorizeRequest(request, env, READ_GRANT)
    if (!auth.ok)
      return json<ApiError>({ error: 'Sign in to view switches.' }, 401)
    return json(await loadSwitches(adapter))
  }

  if (request.method !== 'POST') {
    return new Response('Method not allowed', { status: 405 })
  }
  if (path !== `${page}/switch`) {
    return new Response('Not found', { status: 404 })
  }
  const denied = await rejectUnauthorized(request, env, SWITCH_GRANT)
  if (denied) return denied

  const form = await request.formData()
  const kind = String(form.get('kind') ?? '')
  if (!isSwitchKind(kind))
    return json<ApiError>({ error: 'Unknown routing switch.' }, 400)
  const forceFallback = z
    .literal('true')
    .safeParse(String(form.get('forceFallback'))).success
  try {
    await adapter.upsertProviderFlag(
      ROUTING_SWITCHES[kind].key,
      switchProviderFlag(kind, forceFallback),
    )
  } catch (error) {
    return json<ApiError>({ error: messageFor(error) }, statusFor(error))
  }
  const label = ROUTING_SWITCHES[kind].label
  const notice = forceFallback
    ? `${label} switched off. Their links now send visitors to their fallback.`
    : `${label} switched on.`
  const result: SwitchResult = { notice }
  return json(result)
}
