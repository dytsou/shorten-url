import { rejectUnauthorized } from '../../../middleware/auth.ts'
import { seeOther } from '../../../shared/http.ts'
import type { WorkerEnv } from '../../../shared/types.ts'
import { wantsJson } from '../../../shared/validate.ts'
import { MISSING_LINK } from '../service/admin.ts'
import { DELETE_GRANT, WRITE_GRANT } from './constants.ts'
import type { PageContext } from './render.ts'

function queryRedirect(
  page: string,
  param: 'notice' | 'error',
  text: string,
): Response {
  return seeOther(`${page}?${param}=${encodeURIComponent(text)}`)
}

function formKey(form: FormData): string {
  return String(form.get('key') ?? '')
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
  if (!(await ctx.admin.remove(key))) {
    return queryRedirect(ctx.page, 'error', MISSING_LINK)
  }
  return queryRedirect(ctx.page, 'notice', `Deleted /${key}.`)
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
    if (!result) {
      return Response.json(
        { error: MISSING_LINK },
        { status: 404, headers: { 'cache-control': 'no-store' } },
      )
    }
    return Response.json(
      { key, enabled: result.enabled },
      { headers: { 'cache-control': 'no-store' } },
    )
  }
  if (!result) return queryRedirect(ctx.page, 'error', MISSING_LINK)
  const state = result.enabled ? 'Enabled' : 'Disabled'
  return queryRedirect(ctx.page, 'notice', `${state} /${key}.`)
}
