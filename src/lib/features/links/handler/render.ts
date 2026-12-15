import type { WorkerSettings } from '../../../shared/types.ts'
import {
  blankDraft,
  type Draft,
  draftFromLink,
  isShortLinkKey,
} from '../domain/draft.ts'
import { pageHtml } from '../view/page.ts'
import { PAGE_HEADERS, PAGE_SIZE } from './constants.ts'

export interface PageContext {
  kv: KVNamespace
  worker: WorkerSettings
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

export async function renderPage(
  ctx: PageContext,
  options: RenderOptions = {},
  status = 200,
): Promise<Response> {
  const { kv, worker, page, homePath } = ctx
  const listed = await kv.list({
    limit: PAGE_SIZE,
    cursor: options.cursor || undefined,
  })
  const keys = listed.keys
    .map((item) => item.name)
    .filter((name) => isShortLinkKey(name, worker))
  const rows: Array<{ key: string; value: string }> = []
  for (const key of keys) {
    const value = await kv.get(key)
    if (value !== null) rows.push({ key, value })
  }
  const nextCursor = listed.list_complete ? '' : (listed.cursor ?? '')
  let draft = options.draft ?? blankDraft()
  let editing = Boolean(options.editing)
  if (!options.draft && options.editKey) {
    const current = await kv.get(options.editKey)
    if (current !== null) {
      draft = draftFromLink(options.editKey, current)
      editing = true
    }
  }
  return new Response(
    await pageHtml({
      page,
      homePath,
      draft,
      editing,
      rows,
      nextCursor,
      notice: options.notice ?? '',
      error: options.error ?? '',
    }),
    { status, headers: PAGE_HEADERS },
  )
}
