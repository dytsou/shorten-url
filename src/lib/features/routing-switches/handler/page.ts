import {
  authorizeRequest,
  type Grant,
  LOGIN_PATH,
} from '../../../middleware/auth.ts'
import type { WorkerEnv } from '../../../shared/types.ts'
import {
  createFlagshipAdapter,
  type FlagshipAdapter,
} from '../../flagship/service/index.ts'
import { linksPagePath } from '../../links/handler/index.ts'
import {
  isSwitchKind,
  ROUTING_SWITCHES,
  SWITCH_KINDS,
} from '../domain/switches.ts'
import {
  switchIsForcedToFallback,
  switchProviderFlag,
} from '../service/switches.ts'
import { pageHtml, type SwitchRow } from '../view/html.ts'

export function flagshipPagePath(homePath = '/'): string {
  const base = String(homePath || '/').replace(/\/+$/, '')
  return `${base}/flagship`
}

export const READ_GRANT: Grant = { method: 'GET', path: '/settings/api/flags' }

export const SWITCH_GRANT: Grant = {
  method: 'POST',
  path: '/settings/api/routing-switch',
}

export const PAGE_HEADERS = {
  'content-type': 'text/html;charset=UTF-8',
  'cache-control': 'no-store',
  'x-robots-tag': 'noindex',
}

export function redirect(location: string): Response {
  return new Response(null, { status: 303, headers: { Location: location } })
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

export interface PageContext {
  adapter: FlagshipAdapter
  page: string
  homePath: string
}

export async function renderPage(
  ctx: PageContext,
  options: { notice?: string; error?: string } = {},
  status = 200,
): Promise<Response> {
  let providerFlags: unknown[] = []
  let loadError = ''
  try {
    const flags = await ctx.adapter.listFlags()
    providerFlags = Array.isArray(flags) ? flags : []
  } catch (error) {
    loadError = messageFor(error)
  }
  const switches: SwitchRow[] = SWITCH_KINDS.map((kind) => ({
    kind,
    label: ROUTING_SWITCHES[kind].label,
    summary: ROUTING_SWITCHES[kind].summary,
    forceFallback: switchIsForcedToFallback(providerFlags, kind),
  }))
  return new Response(
    pageHtml({
      page: ctx.page,
      linksPage: linksPagePath(ctx.homePath),
      homePath: ctx.homePath,
      switches,
      notice: options.notice ?? '',
      error: options.error ?? '',
      loadError,
    }),
    { status, headers: PAGE_HEADERS },
  )
}

export async function handleFlagshipPage(
  request: Request,
  env: WorkerEnv,
  {
    adapter = createFlagshipAdapter(env),
    homePath = '/',
  }: { adapter?: FlagshipAdapter; homePath?: string } = {},
): Promise<Response> {
  const url = new URL(request.url)
  const path = url.pathname
  const page = flagshipPagePath(homePath)
  const ctx: PageContext = { adapter, page, homePath }

  if (
    path === page &&
    (request.method === 'GET' || request.method === 'HEAD')
  ) {
    const auth = await authorizeRequest(request, env, READ_GRANT)
    if (!auth.ok)
      return redirect(`${LOGIN_PATH}?next=${encodeURIComponent(page)}`)
    return renderPage(ctx, {
      notice: url.searchParams.get('notice') ?? '',
      error: url.searchParams.get('error') ?? '',
    })
  }

  if (request.method !== 'POST')
    return new Response('Method not allowed', { status: 405 })
  if (path !== `${page}/switch`)
    return new Response('Not found', { status: 404 })

  const auth = await authorizeRequest(request, env, SWITCH_GRANT)
  if (!auth.ok) return new Response(auth.message, { status: auth.status })

  const form = await request.formData()
  const kind = String(form.get('kind') ?? '')
  if (!isSwitchKind(kind)) {
    return renderPage(ctx, { error: 'Unknown routing switch.' }, 400)
  }
  const forceFallback = String(form.get('forceFallback')) === 'true'
  try {
    await adapter.upsertProviderFlag(
      ROUTING_SWITCHES[kind].key,
      switchProviderFlag(kind, forceFallback),
    )
  } catch (error) {
    return renderPage(ctx, { error: messageFor(error) }, statusFor(error))
  }
  const label = ROUTING_SWITCHES[kind].label
  const notice = forceFallback
    ? `${label} switched off. Their links now send visitors to their fallback.`
    : `${label} switched on.`
  return redirect(`${page}?notice=${encodeURIComponent(notice)}`)
}
