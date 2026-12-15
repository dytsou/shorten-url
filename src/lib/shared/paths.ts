function pagePath(homePath: string, page: string): string {
  const base = String(homePath || '/').replace(/\/+$/, '')
  return `${base}/${page}`
}

export function linksPagePath(homePath = '/'): string {
  return pagePath(homePath, 'links')
}

export function flagshipPagePath(homePath = '/'): string {
  return pagePath(homePath, 'flagship')
}
