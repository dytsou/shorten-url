import { HTTP_PROTOCOLS } from './constants.ts'
import type { Endpoints, FrontendSettings } from './types.ts'

function httpUrl(value: unknown): string | null {
  if (typeof value !== 'string' || !value.trim()) return null

  try {
    const url = new URL(value)
    if (!HTTP_PROTOCOLS.has(url.protocol) || url.username || url.password) {
      return null
    }
    return url.href
  } catch {
    return null
  }
}

function pageUrl(path: string, base: string | null): string | null {
  if (!base) return null
  try {
    return new URL(path, base).href
  } catch {
    return null
  }
}

export function endpointsFromFrontend(
  frontend: Partial<FrontendSettings> = {},
): Endpoints {
  const shortenPage = httpUrl(frontend.url)
  const pagesBase = httpUrl(frontend.pagesBase) || shortenPage
  return {
    shortenPage,
    frontendOrigin: shortenPage ? new URL(shortenPage).origin : null,
    notFoundPage: pageUrl('404.html', pagesBase),
    errorPage: pageUrl('error.html', pagesBase),
    safeBrowsingWarning: pageUrl('safe-browsing-warning.html', pagesBase),
    noRefPage: pageUrl('no-ref-page.html', pagesBase),
    safeBrowsing: 'https://safebrowsing.googleapis.com/v4/threatMatches:find',
  }
}
