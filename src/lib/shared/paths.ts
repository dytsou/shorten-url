function trimTrailingSlashes(path: string): string {
  return path.replace(/\/+$/, '')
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
