import { stripTrailingSlashes } from '../lib/path.ts'

function pageHref(homePath: string, page: string): string {
  const base = stripTrailingSlashes(String(homePath || '/'))
  return `${base === '/' ? '' : base}/${page}`
}

export function linksPageHref(homePath = '/'): string {
  return pageHref(homePath, 'links')
}

export function flagshipPageHref(homePath = '/'): string {
  return pageHref(homePath, 'flagship')
}
