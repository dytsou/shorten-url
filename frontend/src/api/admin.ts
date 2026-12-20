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

async function answer<T>(response: Response, fallback: string): Promise<T> {
  const body: unknown = await response.json().catch(() => null)
  if (!response.ok) {
    const message = isApiError(body) ? (body as ApiError).error : fallback
    throw new AdminApiError(message, response.status)
  }
  return body as T
}

function getJson<T>(url: string, fallback: string): Promise<T> {
  return fetch(url, {
    headers: { Accept: 'application/json' },
    credentials: 'same-origin',
  }).then((response) => answer<T>(response, fallback))
}

function postForm<T>(
  url: string,
  fields: FormData,
  fallback: string,
): Promise<T> {
  return fetch(url, {
    method: 'POST',
    body: fields,
    headers: { Accept: 'application/json' },
    credentials: 'same-origin',
  }).then((response) => answer<T>(response, fallback))
}

export function fetchLinksPage(
  page: string,
  search: string,
): Promise<LinksPage> {
  return getJson<LinksPage>(
    `${page}/api${search}`,
    'Links could not be loaded.',
  )
}

export function toggleLink(
  page: string,
  key: string,
  search: string,
): Promise<LinkToggleResult> {
  return postForm<LinkToggleResult>(
    `${page}/toggle`,
    positionForm(key, search),
    'The link could not be changed.',
  )
}

export function deleteLink(
  page: string,
  key: string,
  search: string,
): Promise<LinkDeleteResult> {
  return postForm<LinkDeleteResult>(
    `${page}/delete`,
    positionForm(key, search),
    'The link could not be deleted.',
  )
}

export function fetchSwitches(page: string): Promise<SwitchesPage> {
  return getJson<SwitchesPage>(
    `${page}/api`,
    'Routing switches could not be loaded.',
  )
}

export function setSwitch(
  page: string,
  kind: string,
  forceFallback: boolean,
): Promise<SwitchResult> {
  const fields = new FormData()
  fields.set('kind', kind)
  fields.set('forceFallback', forceFallback ? 'true' : 'false')
  return postForm<SwitchResult>(
    `${page}/switch`,
    fields,
    'The switch could not be changed.',
  )
}
