export type Route =
  | { name: 'shorten' }
  | { name: 'links'; page: string }
  | { name: 'flagship'; page: string }
  | { name: 'login' }

const ADMIN_SUFFIXES = ['/links', '/flagship'] as const

// Drops trailing slashes one at a time, so no pattern can backtrack.
function withoutTrailingSlash(pathname: string): string {
  let end = pathname.length
  while (end > 1 && pathname.charAt(end - 1) === '/') end -= 1
  return pathname.slice(0, end)
}

// The admin pages sit under the home path, so the route is read from the
// end of the path. The login page is always at /auth.
export function resolveRoute(pathname: string): Route {
  const path = withoutTrailingSlash(pathname)
  if (path === '/auth') return { name: 'login' }
  if (path.endsWith('/links')) return { name: 'links', page: path }
  if (path.endsWith('/flagship')) return { name: 'flagship', page: path }
  return { name: 'shorten' }
}

// The home path the current page belongs to, for links back to the shortener.
export function homeBase(pathname: string): string {
  const path = withoutTrailingSlash(pathname)
  if (path === '/auth') return '/'
  for (const suffix of ADMIN_SUFFIXES) {
    if (path.endsWith(suffix)) return path.slice(0, -suffix.length) || '/'
  }
  return path || '/'
}

// A path under the home path, such as /links or /shorten/links.
export function pathUnder(home: string, segment: string): string {
  return `${home === '/' ? '' : home}/${segment}`
}
