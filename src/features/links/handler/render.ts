import { HTML_PAGE_HEADERS } from '../../../shared/http.ts'
import type { LinkAdmin } from '../service/admin.ts'
import { pageHtml } from '../view/page.tsx'

const LIST_CACHE_CONTROL = 'private, max-age=60'

export interface PageContext {
  admin: LinkAdmin
  page: string
  homePath: string
}

export interface RenderOptions {
  q?: string
  cursor?: string
  back?: string[]
  notice?: string
  error?: string
}

export async function renderPage(
  ctx: PageContext,
  options: RenderOptions = {},
  status = 200,
): Promise<Response> {
  const { admin, page, homePath } = ctx
  const q = options.q ?? ''
  const cursor = options.cursor ?? ''
  const back = options.back ?? []
  const listing = await admin.listLinks({ cursor, prefix: q })
  const notice = options.notice ?? ''
  const error = options.error ?? ''
  // Plain list views may be cached briefly by this browser so the next page
  // prefetched from the previous one loads instantly. Redirect messages are not.
  const headers =
    notice || error
      ? HTML_PAGE_HEADERS
      : { ...HTML_PAGE_HEADERS, 'cache-control': LIST_CACHE_CONTROL }
  return new Response(
    await pageHtml({
      page,
      homePath,
      q,
      cursor,
      back,
      rows: listing.rows,
      nextCursor: listing.nextCursor,
      notice,
      error,
    }),
    { status, headers },
  )
}
