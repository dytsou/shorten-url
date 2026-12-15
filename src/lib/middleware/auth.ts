import { createPattern, KvTokenStore } from '@dytsou/pattern'
import { adminRoles, patternAdmin } from '@dytsou/pattern/hono'
import { stringifySetCookie } from 'cookie'
import { readCookie } from '../shared/cookies.ts'
import { log, logError } from '../shared/observability.ts'
import type { WorkerEnv } from '../shared/types.ts'

export const ADMIN_BASE_PATH = '/admin'
export const LOGIN_PATH = '/auth'
export const SESSION_COOKIE = 'shorten_url_pat'

export type HttpMethod = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE'

export interface Grant {
  method: HttpMethod
  path: string
}

export type AuthResult =
  | { ok: true }
  | { ok: false; status: number; message: string; reason: string }

export type AuthPattern = ReturnType<typeof createPattern>

export const APP_GRANT: Grant = { method: 'POST', path: '/shorten' }

const ADMIN_GRANTS: Grant[] = [
  { method: 'GET', path: '/admin/**' },
  { method: 'POST', path: '/admin/**' },
]

const MEMBER_GRANTS: Grant[] = [
  { method: 'POST', path: '/' },
  { method: 'POST', path: '/shorten' },
  { method: 'GET', path: '/settings/api/**' },
  { method: 'POST', path: '/settings/api/**' },
  { method: 'PUT', path: '/settings/api/**' },
]

const ROLE_OPTIONS = {
  basePath: ADMIN_BASE_PATH,
  owner: { grants: [...ADMIN_GRANTS, ...MEMBER_GRANTS], days: 90 },
  member: { grants: MEMBER_GRANTS, days: 30 },
}

const UNAUTHENTICATED_REASONS: ReadonlySet<string> = new Set([
  'missing_token',
  'invalid_token',
  'expired',
  'revoked',
])
const UNSAFE_METHODS: ReadonlySet<string> = new Set([
  'POST',
  'PUT',
  'PATCH',
  'DELETE',
])

function tokenStore(kv: KVNamespace): KvTokenStore {
  return new KvTokenStore(kv, { requireRecord: true })
}

export function createAuthPattern(env: WorkerEnv): AuthPattern {
  return createPattern({
    secret: env.PATTERN_SECRET as string,
    store: tokenStore(env.TOKENS as KVNamespace),
    roles: adminRoles(ROLE_OPTIONS),
  })
}

function isConfigured(env: WorkerEnv | undefined): boolean {
  return Boolean(env?.PATTERN_SECRET && env?.TOKENS)
}

function headerToken(request: Request): string | undefined {
  const match = /^Bearer\s+(\S+)$/i.exec(
    request.headers.get('authorization') || '',
  )
  return match?.[1]
}

function fallbackDenialMessage(status: number): string {
  switch (status) {
    case 401:
      return 'A valid access token is required'
    case 403:
      return 'This access token cannot use this endpoint'
    default:
      return 'Authentication is not configured'
  }
}

function denied(status: number, reason: string, message?: string): AuthResult {
  return {
    ok: false,
    status,
    message: message ?? fallbackDenialMessage(status),
    reason,
  }
}

export async function rejectUnauthorized(
  request: Request,
  env: WorkerEnv,
  grant: Grant,
): Promise<Response | null> {
  const auth = await authorizeRequest(request, env, grant)
  return auth.ok ? null : new Response(auth.message, { status: auth.status })
}

export function sessionCookie(token: string): string {
  return stringifySetCookie({
    name: SESSION_COOKIE,
    value: token,
    path: '/',
    httpOnly: true,
    secure: true,
    sameSite: 'strict',
  })
}

export async function decideToken(
  env: WorkerEnv,
  token: string | undefined,
  target: Grant,
): Promise<AuthResult> {
  if (!isConfigured(env)) return denied(503, 'auth_unconfigured')

  let decision: { allow: boolean; reason: string }
  try {
    const pattern = await createAuthPattern(env)
    decision = (await pattern.decide(
      token as string,
      target.method,
      target.path,
    )) as {
      allow: boolean
      reason: string
    }
  } catch (error) {
    logError('auth.unavailable', error)
    return denied(503, 'auth_unavailable')
  }

  if (decision.allow) return { ok: true }
  const status = UNAUTHENTICATED_REASONS.has(decision.reason) ? 401 : 403
  return denied(status, decision.reason)
}

export async function authorizeRequest(
  request: Request,
  env: WorkerEnv,
  target?: Grant,
): Promise<AuthResult> {
  const resolved: Grant = target ?? {
    method: request.method as HttpMethod,
    path: new URL(request.url).pathname,
  }
  if (request.headers.get('authorization')) {
    return decideToken(env, headerToken(request), resolved)
  }

  const token = readCookie(request, SESSION_COOKIE)
  if (token && UNSAFE_METHODS.has(request.method)) {
    const origin = request.headers.get('origin')
    if (origin !== new URL(request.url).origin) {
      return denied(
        403,
        'origin_denied',
        'Cross-origin writes with a session cookie are not allowed',
      )
    }
  }
  return decideToken(env, token, resolved)
}

const adminApp = patternAdmin({
  basePath: ADMIN_BASE_PATH,
  secret: (c) => (c.env as WorkerEnv).PATTERN_SECRET as string,
  store: (c) => tokenStore((c.env as WorkerEnv).TOKENS as KVNamespace),
  owner: ROLE_OPTIONS.owner,
  member: ROLE_OPTIONS.member,
})

export function isAdminPath(pathname: string): boolean {
  return (
    pathname === ADMIN_BASE_PATH || pathname.startsWith(`${ADMIN_BASE_PATH}/`)
  )
}

export function handleAdminRequest(
  request: Request,
  env: WorkerEnv,
): Response | Promise<Response> {
  if (!isConfigured(env)) {
    log('error', 'auth.admin_unconfigured', {})
    return new Response(
      JSON.stringify({
        status: 503,
        message: 'Authentication is not configured',
      }),
      {
        status: 503,
        headers: { 'content-type': 'application/json;charset=UTF-8' },
      },
    )
  }
  return adminApp.fetch(request, env as never)
}
