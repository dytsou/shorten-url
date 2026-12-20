import { parseCookie, stringifySetCookie } from 'cookie'

const PERSISTENT_COOKIE_MAX_AGE = 31536000

export function readCookie(request: Request, name: string): string | undefined {
  return parseCookie(request.headers.get('cookie') ?? '')[name] || undefined
}

export function persistentCookie(name: string, value: string): string {
  return stringifySetCookie({
    name,
    value,
    maxAge: PERSISTENT_COOKIE_MAX_AGE,
    path: '/',
    httpOnly: true,
    secure: true,
    sameSite: 'lax',
  })
}
