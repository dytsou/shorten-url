function trimTrailingSlashes(path: string): string {
  let end = path.length
  while (end > 0 && path[end - 1] === '/') end -= 1
  return path.slice(0, end)
}

export function trimSlashes(path: string): string {
  let start = 0
  while (start < path.length && path[start] === '/') start += 1
  return trimTrailingSlashes(path.slice(start))
}

function pagePath(homePath: string, page: string): string {
  return `${trimTrailingSlashes(String(homePath || '/'))}/${page}`
}

export function linksPagePath(homePath = '/'): string {
  return pagePath(homePath, 'links')
}

export function flagshipPagePath(homePath = '/'): string {
  return pagePath(homePath, 'flagship')
}

export function isPathWithin(pathname: string, base: string): boolean {
  return pathname === base || pathname.startsWith(`${base}/`)
}
