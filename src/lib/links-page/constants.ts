import type { Grant } from '../auth.ts'

export const READ_GRANT: Grant = { method: 'GET', path: '/settings/api/links' }

export const WRITE_GRANT: Grant = {
  method: 'POST',
  path: '/settings/api/links',
}

export const DELETE_GRANT: Grant = {
  method: 'POST',
  path: '/settings/api/links/delete',
}

export const PAGE_SIZE = 50

export const HASH_KEY: RegExp = /^[0-9a-f]{128}$/

export const PAGE_HEADERS = {
  'content-type': 'text/html;charset=UTF-8',
  'cache-control': 'no-store',
  'x-robots-tag': 'noindex',
}
