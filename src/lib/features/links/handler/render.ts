import { HTML_PAGE_HEADERS } from '../../../shared/http.ts'
import type { LinkAdmin } from '../service/admin.ts'
import { pageHtml } from '../view/page.ts'

export interface PageContext {
  admin: LinkAdmin
  page: string
  homePath: string
}

export interface RenderOptions {
  cursor?: string
  notice?: string
  error?: string
}

export async function renderPage(
  ctx: PageContext,
  options: RenderOptions = {},
  status = 200,
): Promise<Response> {
  const { admin, page, homePath } = ctx
  const listing = await admin.listLinks(options.cursor ?? '')
  return new Response(
    await pageHtml({
      page,
      homePath,
      rows: listing.rows,
      nextCursor: listing.nextCursor,
      notice: options.notice ?? '',
      error: options.error ?? '',
    }),
    { status, headers: HTML_PAGE_HEADERS },
  )
}
