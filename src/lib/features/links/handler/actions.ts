import { rejectUnauthorized } from '../../../middleware/auth.ts'
import { seeOther } from '../../../shared/http.ts'
import type { WorkerEnv } from '../../../shared/types.ts'
import { wantsJson } from '../../../shared/validate.ts'
import { MISSING_LINK } from '../service/admin.ts'
import { listHref } from '../view/page.ts'
import { DELETE_GRANT, WRITE_GRANT } from './constants.ts'
import type { PageContext } from './render.ts'

const NO_STORE = { 'cache-control': 'no-store' }

function formKey(form: FormData): string {
  return String(form.get('key') ?? '')
}

// A plain form post returns to the same listing: same search, same page trail.
function backToList(
  ctx: PageContext,
  form: FormData,
  param: 'notice' | 'error',
  text: string,
): Response {
  const href = listHref(ctx.page, {
    q: String(form.get('q') ?? ''),
    cursor: String(form.get('cursor') ?? ''),
    back: form.getAll('back').map(String),
  })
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
  const removed = await ctx.admin.remove(key)
  if (wantsJson(request)) {
    return removed
      ? Response.json({ key }, { headers: NO_STORE })
      : Response.json(
          { error: MISSING_LINK },
          { status: 404, headers: NO_STORE },
        )
  }
  if (!removed) return backToList(ctx, form, 'error', MISSING_LINK)
  return backToList(ctx, form, 'notice', `Deleted /${key}.`)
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
  const result = await ctx.admin.toggle(key)
  if (wantsJson(request)) {
    return result
      ? Response.json({ key, enabled: result.enabled }, { headers: NO_STORE })
      : Response.json(
          { error: MISSING_LINK },
          { status: 404, headers: NO_STORE },
        )
  }
  if (!result) return backToList(ctx, form, 'error', MISSING_LINK)
  const state = result.enabled ? 'Enabled' : 'Disabled'
  return backToList(ctx, form, 'notice', `${state} /${key}.`)
}
