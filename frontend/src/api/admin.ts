import {
  type ApiError,
  isApiError,
  type LinkDeleteResult,
  type LinksPage,
  type LinkToggleResult,
  type SwitchesPage,
  type SwitchResult,
} from '../../../src/shared/api-contract.ts'
import { positionForm } from '../lib/position.ts'

// The admin pages talk to the Worker through the contract in
// src/shared/api-contract.ts. Anything else is an error.
export class AdminApiError extends Error {
  readonly status: number

  constructor(message: string, status: number) {
    super(message)
    this.name = 'AdminApiError'
    this.status = status
  }
}

// The routes a page serves under its path. No other path segment can be
// requested through the client.
export type PageAction = 'api' | 'toggle' | 'delete' | 'switch'

// The URL of one action under a page path, on this origin. The query is parsed
// and written back, so the request cannot leave the page's own path or origin.
export function pageUrl(page: string, action: PageAction, query = ''): string {
  const origin = window.location.origin
  const url = new URL(`${page}/${action}`, origin)
  if (url.origin !== origin || !url.pathname.startsWith(`${page}/`)) {
    throw new AdminApiError('The request is outside this page.', 400)
  }
  url.search = new URLSearchParams(query).toString()
  return `${url.pathname}${url.search}`
}

async function answer<T>(response: Response, fallback: string): Promise<T> {
  const body: unknown = await response.json().catch(() => null)
  if (!response.ok) {
    const message = isApiError(body) ? (body as ApiError).error : fallback
    throw new AdminApiError(message, response.status)
  }
  return body as T
}

// The one place this client sends a request. The path is resolved against this
// page's origin, and the request is refused before it is sent unless the result
// is still on that origin.
function sameOriginRequest(path: string, init: RequestInit): Promise<Response> {
  const origin = window.location.origin
  const target = new URL(path, origin)
  if (target.origin !== origin) {
    throw new AdminApiError('The request is outside this page.', 400)
  }
  return fetch(target.href, init)
}

async function getJson<T>(path: string, fallback: string): Promise<T> {
  const response = await sameOriginRequest(path, {
    headers: { Accept: 'application/json' },
    credentials: 'same-origin',
  })
  return answer<T>(response, fallback)
}

async function postForm<T>(
  url: string,
  fields: FormData,
  fallback: string,
): Promise<T> {
  const response = await sameOriginRequest(url, {
    method: 'POST',
    body: fields,
    headers: { Accept: 'application/json' },
    credentials: 'same-origin',
  })
  return answer<T>(response, fallback)
}

export async function fetchLinksPage(
  page: string,
  search: string,
): Promise<LinksPage> {
  return getJson<LinksPage>(
    pageUrl(page, 'api', search),
    'Links could not be loaded.',
  )
}

// Loads the next page into the browser cache. A failure here costs nothing.
export function prefetchLinksPage(page: string, query: string): void {
  void sameOriginRequest(pageUrl(page, 'api', query), {
    headers: { Accept: 'application/json' },
    credentials: 'same-origin',
  }).catch(() => undefined)
}

export async function toggleLink(
  page: string,
  key: string,
  search: string,
): Promise<LinkToggleResult> {
  return postForm<LinkToggleResult>(
    pageUrl(page, 'toggle'),
    positionForm(key, search),
    'The link could not be changed.',
  )
}

export async function deleteLink(
  page: string,
  key: string,
  search: string,
): Promise<LinkDeleteResult> {
  return postForm<LinkDeleteResult>(
    pageUrl(page, 'delete'),
    positionForm(key, search),
    'The link could not be deleted.',
  )
}

export async function fetchSwitches(page: string): Promise<SwitchesPage> {
  return getJson<SwitchesPage>(
    pageUrl(page, 'api'),
    'Routing switches could not be loaded.',
  )
}

export async function setSwitch(
  page: string,
  kind: string,
  forceFallback: boolean,
): Promise<SwitchResult> {
  const fields = new FormData()
  fields.set('kind', kind)
  fields.set('forceFallback', forceFallback ? 'true' : 'false')
  return postForm<SwitchResult>(
    pageUrl(page, 'switch'),
    fields,
    'The switch could not be changed.',
  )
}
