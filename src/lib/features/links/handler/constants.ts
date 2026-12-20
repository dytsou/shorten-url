import type { Grant } from '../../../middleware/auth.ts'

export const READ_GRANT: Grant = { method: 'GET', path: '/settings/api/links' }

export const WRITE_GRANT: Grant = {
  method: 'POST',
  path: '/settings/api/links',
}

export const DELETE_GRANT: Grant = {
  method: 'POST',
  path: '/settings/api/links/delete',
}
