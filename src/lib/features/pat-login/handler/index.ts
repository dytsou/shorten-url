import {
  APP_GRANT,
  authorizeRequest,
  decideToken,
  LOGIN_PATH,
  sessionCookie,
} from '../../../middleware/auth.ts'
import type { WorkerEnv } from '../../../shared/types.ts'
import { loginPage } from '../view/page.ts'

const PAGE_HEADERS = {
  'content-type': 'text/html;charset=UTF-8',
  'cache-control': 'no-store',
  'x-robots-tag': 'noindex',
}
const SAFE_BASE = 'https://shorten-url.invalid'

export function safeNextPath(value: unknown, fallback: string): string {
  if (typeof value !== 'string' || !value.startsWith('/')) return fallback
  if (value.startsWith('//') || value.includes('\\')) return fallback
  try {
    const url = new URL(value, SAFE_BASE)
    if (url.origin !== SAFE_BASE || url.pathname === LOGIN_PATH) return fallback
    return `${url.pathname}${url.search}`
  } catch {
    return fallback
  }
}

function redirect(
  location: string,
  headers: Record<string, string> = {},
): Response {
  return new Response(null, {
    status: 303,
    headers: { Location: location, ...headers },
  })
}

export async function handleLoginRequest(
  request: Request,
  env: WorkerEnv,
  fallbackNext: string,
): Promise<Response> {
  const url = new URL(request.url)

  if (request.method === 'GET' || request.method === 'HEAD') {
    const next = safeNextPath(url.searchParams.get('next'), fallbackNext)
    const current = await authorizeRequest(request, env, APP_GRANT)
    if (current.ok) return redirect(next)
    return new Response(
      request.method === 'HEAD'
        ? null
        : loginPage({ next, failed: url.searchParams.get('error') === '1' }),
      { headers: PAGE_HEADERS },
    )
  }

  if (request.method !== 'POST')
    return new Response('Method not allowed', { status: 405 })
  if (request.headers.get('origin') !== url.origin) {
    return new Response('Cross-origin login is not allowed', { status: 403 })
  }

  const form = await request.formData()
  const token = String(form.get('token') ?? '').trim()
  const next = safeNextPath(form.get('next'), fallbackNext)
  const decision = await decideToken(env, token, APP_GRANT)
  if (!decision.ok) {
    const retry = new URL(LOGIN_PATH, url.origin)
    retry.searchParams.set('next', next)
    retry.searchParams.set('error', '1')
    return redirect(`${retry.pathname}${retry.search}`)
  }
  return redirect(next, { 'Set-Cookie': sessionCookie(token) })
}
