import type { LinkAdmin } from '../service/admin.ts'

export interface LinksContext {
  admin: LinkAdmin
  page: string
}
