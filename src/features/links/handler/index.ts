import { authorizeRequest, LOGIN_PATH } from '../../../middleware/auth.ts'
import { seeOther } from '../../../shared/http.ts'
import { KvLinkStore } from '../../../shared/link/index.ts'
import { linksPagePath } from '../../../shared/paths.ts'
import type { WorkerEnv, WorkerSettings } from '../../../shared/types.ts'
import { fetchFrontendAsset } from '../../assets/service/assets.ts'
import { LinkAdmin } from '../service/admin.ts'
import { deleteLink, toggleLink } from './actions.ts'
import { READ_GRANT } from './constants.ts'
import type { LinksContext } from './context.ts'
import { listApi } from './list.ts'

export async function handleLinksPage(
  request: Request,
  env: WorkerEnv,
  {
    homePath = '/',
    worker,
    kv = env.LINKS as KVNamespace,
    admin = new LinkAdmin(new KvLinkStore(kv), worker),
  }: {
    homePath?: string
    worker: WorkerSettings
    kv?: KVNamespace
    admin?: LinkAdmin
  },
): Promise<Response> {
  const url = new URL(request.url)
  const page = linksPagePath(homePath)
  const ctx: LinksContext = { admin, page }
  const isRead = request.method === 'GET' || request.method === 'HEAD'

  if (url.pathname === page && isRead) {
    // The page is the frontend shell. Its data comes from the API below.
    const auth = await authorizeRequest(request, env, READ_GRANT)
    if (!auth.ok) {
      return seeOther(`${LOGIN_PATH}?next=${encodeURIComponent(page)}`)
    }
    return fetchFrontendAsset(env, request, '/')
  }
  if (url.pathname === `${page}/api` && isRead) {
    return listApi(ctx, request, env, url)
  }
  if (request.method !== 'POST') {
    return new Response('Method not allowed', { status: 405 })
  }
  const form = await request.formData()
  if (url.pathname === `${page}/toggle`) {
    return toggleLink(ctx, request, env, form)
  }
  if (url.pathname === `${page}/delete`) {
    return deleteLink(ctx, request, env, form)
  }
  return new Response('Not found', { status: 404 })
}
