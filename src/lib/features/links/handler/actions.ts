import { rejectUnauthorized } from '../../../middleware/auth.ts'
import { seeOther } from '../../../shared/http.ts'
import type { WorkerEnv } from '../../../shared/types.ts'
import { wantsJson } from '../../../shared/validate.ts'
import { MISSING_LINK } from '../service/admin.ts'
import { listHref } from '../view/page.ts'
import { DELETE_GRANT, WRITE_GRANT } from './constants.ts'
import type { PageContext } from './render.ts'

const NO_STORE = { 'cache-control': 'no-store' }

interface ListPosition {
  q: string
  cursor: string
  back: string[]
}

function formKey(form: FormData): string {
  return String(form.get('key') ?? '')
}

// The search and page trail travel with the form as hidden fields.
function positionFrom(form: FormData): ListPosition {
  return {
    q: String(form.get('q') ?? ''),
    cursor: String(form.get('cursor') ?? ''),
    back: form.getAll('back').map(String),
  }
}

function redirectTo(
  ctx: PageContext,
  position: ListPosition,
  param: 'notice' | 'error',
  text: string,
): Response {
  const href = listHref(ctx.page, position)
  const separator = href.includes('?') ? '&' : '?'
  return seeOther(`${href}${separator}${param}=${encodeURIComponent(text)}`)
}

export async function deleteLink(
  ctx: PageContext,
  request: Request,
  env: WorkerEnv,
  form: FormData,
): Promise<Response> {
  const denied = await rejectUnauthorized(request, env, DELETE_GRANT)
  if (denied) return denied
  const key = formKey(form)
  const position = positionFrom(form)
  if (!(await ctx.admin.remove(key))) {
    return redirectTo(ctx, position, 'error', MISSING_LINK)
  }
  const notice = `Deleted /${key}.`
  const listing = await ctx.admin.listLinks({
    cursor: position.cursor,
    prefix: position.q,
  })
  if (listing.rows.length === 0 && position.back.length > 0) {
    // The page is empty now, so show the page before it.
    return redirectTo(
      ctx,
      {
        q: position.q,
        cursor: position.back[position.back.length - 1] ?? '',
        back: position.back.slice(0, -1),
      },
      'notice',
      notice,
    )
  }
  return redirectTo(ctx, position, 'notice', notice)
}

export async function toggleLink(
  ctx: PageContext,
  request: Request,
  env: WorkerEnv,
  form: FormData,
): Promise<Response> {
  const denied = await rejectUnauthorized(request, env, WRITE_GRANT)
  if (denied) return denied
  const key = formKey(form)
  const position = positionFrom(form)
  const result = await ctx.admin.toggle(key)
  if (wantsJson(request)) {
    return result
      ? Response.json({ key, enabled: result.enabled }, { headers: NO_STORE })
      : Response.json(
          { error: MISSING_LINK },
          { status: 404, headers: NO_STORE },
        )
  }
  if (!result) return redirectTo(ctx, position, 'error', MISSING_LINK)
  const state = result.enabled ? 'Enabled' : 'Disabled'
  return redirectTo(ctx, position, 'notice', `${state} /${key}.`)
}
