import { HTML_PAGE_HEADERS } from '../../../shared/http.ts'
import { blankDraft, type Draft, draftFromLink } from '../domain/draft.ts'
import type { LinkAdmin } from '../service/admin.ts'
import { pageHtml } from '../view/page.ts'

export interface PageContext {
  admin: LinkAdmin
  page: string
  homePath: string
}

export interface RenderOptions {
  cursor?: string
  editKey?: string
  editing?: boolean
  draft?: Draft
  notice?: string
  error?: string
}

const SPLIT_EDIT_MESSAGE =
  'A/B links cannot be edited here. Disable or delete it instead.'

export async function renderPage(
  ctx: PageContext,
  options: RenderOptions = {},
  status = 200,
): Promise<Response> {
  const { admin, page, homePath } = ctx
  const listing = await admin.listLinks(options.cursor ?? '')
  let draft = options.draft ?? blankDraft()
  let editing = Boolean(options.editing)
  let error = options.error ?? ''
  if (!options.draft && options.editKey) {
    const current = await admin.find(options.editKey)
    if (current !== null) {
      const loaded = draftFromLink(options.editKey, current)
      if (loaded.mode === 'ab') {
        error = SPLIT_EDIT_MESSAGE
      } else {
        draft = loaded
        editing = true
      }
    }
  }
  return new Response(
    await pageHtml({
      page,
      homePath,
      draft,
      editing,
      rows: listing.rows,
      nextCursor: listing.nextCursor,
      notice: options.notice ?? '',
      error,
    }),
    { status, headers: HTML_PAGE_HEADERS },
  )
}
