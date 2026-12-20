import { z } from 'zod'
import {
  APP_GRANT,
  authorizeRequest,
  decideToken,
  LOGIN_PATH,
  sessionCookie,
} from '../../../middleware/auth.ts'
import { HTML_PAGE_HEADERS, seeOther } from '../../../shared/http.ts'
import type { WorkerEnv } from '../../../shared/types.ts'
import { loginPage } from '../view/page.tsx'

const SAFE_BASE = 'https://shorten-url.invalid'

const safeNext = z
  .string()
  .startsWith('/')
  .refine((value) => !value.startsWith('//') && !value.includes('\\'))
  .refine((value) => {
    try {
      const url = new URL(value, SAFE_BASE)
      return url.origin === SAFE_BASE && url.pathname !== LOGIN_PATH
    } catch {
      return false
    }
  })

export function safeNextPath(value: unknown, fallback: string): string {
  const parsed = safeNext.safeParse(value)
  if (!parsed.success) return fallback
  const url = new URL(parsed.data, SAFE_BASE)
  return `${url.pathname}${url.search}`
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
    if (current.ok) return seeOther(next)
    return new Response(
      request.method === 'HEAD'
        ? null
        : await loginPage({
            next,
            failed: url.searchParams.get('error') === '1',
          }),
      { headers: HTML_PAGE_HEADERS },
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
    return seeOther(`${retry.pathname}${retry.search}`)
  }
  return seeOther(next, { 'Set-Cookie': sessionCookie(token) })
}
