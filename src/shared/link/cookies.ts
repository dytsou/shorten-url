import { persistentCookie } from '../cookies.ts'
import { VISITOR_COOKIE } from './constants.ts'

export function visitorCookie(visitorId: string): string {
  return persistentCookie(VISITOR_COOKIE, visitorId)
}
