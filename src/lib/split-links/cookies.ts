import { parseCookie, stringifySetCookie } from 'cookie'
import { VISITOR_COOKIE } from './constants.ts'

export function readCookie(request: Request, name: string): string | undefined {
  return parseCookie(request.headers.get('cookie') ?? '')[name] || undefined
}

export function visitorCookie(visitorId: string): string {
  return stringifySetCookie({
    name: VISITOR_COOKIE,
    value: visitorId,
    maxAge: 31536000,
    path: '/',
    httpOnly: true,
    secure: true,
    sameSite: 'lax',
  })
}
