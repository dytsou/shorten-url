import { rejectUnauthorized } from '../../../middleware/auth.ts'
import { seeOther } from '../../../shared/http.ts'
import type { WorkerEnv } from '../../../shared/types.ts'
import { formKey, isUpdateIntent, readDraft } from '../domain/draft.ts'
import { MISSING_LINK } from '../service/admin.ts'
import { DELETE_GRANT, READ_GRANT, WRITE_GRANT } from './constants.ts'
import { type PageContext, renderPage } from './render.ts'

function queryRedirect(
  page: string,
  param: 'notice' | 'error',
  text: string,
): Response {
  return seeOther(`${page}?${param}=${encodeURIComponent(text)}`)
}

export async function addRow(
  ctx: PageContext,
  request: Request,
  env: WorkerEnv,
  form: FormData,
): Promise<Response> {
  const denied = await rejectUnauthorized(request, env, READ_GRANT)
  if (denied) return denied
  const draft = readDraft(form)
  if (String(form.get('add')) === 'rule')
    draft.rules.push({ cidr: '', url: '', enabled: true })
  else draft.variants.push({ url: '', weight: '', enabled: true })
  return renderPage(ctx, { draft, editing: isUpdateIntent(form) })
}

export async function saveLink(
  ctx: PageContext,
  request: Request,
  env: WorkerEnv,
  form: FormData,
): Promise<Response> {
  const draft = readDraft(form)
  const editing = isUpdateIntent(form)
  const denied = await rejectUnauthorized(request, env, WRITE_GRANT)
  if (denied) return denied

  const outcome = await ctx.admin.save(draft, editing)
  if (!outcome.ok) {
    return renderPage(
      ctx,
      { draft: { ...draft, key: outcome.key }, editing, error: outcome.error },
      outcome.status,
    )
  }
  return queryRedirect(ctx.page, 'notice', `Saved /${outcome.key}.`)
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
  if (!result) return queryRedirect(ctx.page, 'error', MISSING_LINK)
  const state = result.enabled ? 'Enabled' : 'Disabled'
  return queryRedirect(ctx.page, 'notice', `${state} /${key}.`)
}
