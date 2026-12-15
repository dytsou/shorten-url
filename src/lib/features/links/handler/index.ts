import { authorizeRequest, LOGIN_PATH } from '../../../middleware/auth.ts'
import type { WorkerEnv, WorkerSettings } from '../../../shared/types.ts'
import {
  addRow,
  deleteLink,
  redirect,
  saveLink,
  toggleLink,
} from './actions.ts'
import { READ_GRANT } from './constants.ts'
import { type PageContext, renderPage } from './render.ts'

export function linksPagePath(homePath = '/'): string {
  const base = String(homePath || '/').replace(/\/+$/, '')
  return `${base}/links`
}

export async function handleLinksPage(
  request: Request,
  env: WorkerEnv,
  {
    homePath = '/',
    worker,
    kv = env.LINKS as KVNamespace,
  }: { homePath?: string; worker: WorkerSettings; kv?: KVNamespace },
): Promise<Response> {
  const url = new URL(request.url)
  const page = linksPagePath(homePath)
  const ctx: PageContext = { kv, worker, page, homePath }

  if (
    url.pathname === page &&
    (request.method === 'GET' || request.method === 'HEAD')
  ) {
    const auth = await authorizeRequest(request, env, READ_GRANT)
    if (!auth.ok)
      return redirect(`${LOGIN_PATH}?next=${encodeURIComponent(page)}`)
    return renderPage(ctx, {
      cursor: url.searchParams.get('cursor') ?? '',
      editKey: url.searchParams.get('edit') ?? '',
      notice: url.searchParams.get('notice') ?? '',
      error: url.searchParams.get('error') ?? '',
    })
  }

  if (request.method !== 'POST')
    return new Response('Method not allowed', { status: 405 })
  const form = await request.formData()
  if (url.pathname === `${page}/row`) return addRow(ctx, request, env, form)
  if (url.pathname === `${page}/save`) return saveLink(ctx, request, env, form)
  if (url.pathname === `${page}/delete`)
    return deleteLink(ctx, request, env, form)
  if (url.pathname === `${page}/toggle`)
    return toggleLink(ctx, request, env, form)
  return new Response('Not found', { status: 404 })
}
