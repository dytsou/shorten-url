import { rejectUnauthorized } from '../../../middleware/auth.ts'
import type {
  ApiError,
  LinkDeleteResult,
  LinkToggleResult,
} from '../../../shared/api-contract.ts'
import type { WorkerEnv } from '../../../shared/types.ts'
import { LINK_QUERY_MAX_LENGTH, MISSING_LINK } from '../service/admin.ts'
import { DELETE_GRANT, WRITE_GRANT } from './constants.ts'
import type { LinksContext } from './context.ts'
import { jsonResponse } from './json.ts'
import {
  type ListState,
  listQuery,
  previousState,
  stateFromParams,
} from './list-state.ts'

function positionFrom(form: FormData): ListState {
  const params = new URLSearchParams()
  for (const name of ['q', 'cursor']) {
    const value = form.get(name)
    if (typeof value === 'string') params.set(name, value)
  }
  for (const entry of form.getAll('back')) {
    if (typeof entry === 'string') params.append('back', entry)
  }
  return stateFromParams(params, LINK_QUERY_MAX_LENGTH)
}

// The page before this one when deleting left the current page empty.
async function previousWhenEmpty(
  ctx: LinksContext,
  position: ListState,
): Promise<ListState | null> {
  const listing = await ctx.admin.listLinks({
    cursor: position.cursor,
    prefix: position.q,
  })
  if (listing.rows.length > 0) return null
  return previousState(position)
}

export async function toggleLink(
  ctx: LinksContext,
  request: Request,
  env: WorkerEnv,
  form: FormData,
): Promise<Response> {
  const denied = await rejectUnauthorized(request, env, WRITE_GRANT)
  if (denied) return denied
  const key = String(form.get('key') ?? '')
  const result = await ctx.admin.toggle(key)
  if (!result) return jsonResponse<ApiError>({ error: MISSING_LINK }, 404)
  const body: LinkToggleResult = { key, enabled: result.enabled }
  return jsonResponse(body)
}

export async function deleteLink(
  ctx: LinksContext,
  request: Request,
  env: WorkerEnv,
  form: FormData,
): Promise<Response> {
  const denied = await rejectUnauthorized(request, env, DELETE_GRANT)
  if (denied) return denied
  const key = String(form.get('key') ?? '')
  if (!(await ctx.admin.remove(key))) {
    return jsonResponse({ error: MISSING_LINK }, 404)
  }
  const previous = await previousWhenEmpty(ctx, positionFrom(form))
  // null means the deleted link did not empty the page.
  const body: LinkDeleteResult = {
    key,
    previousQuery: previous ? listQuery(previous) : null,
  }
  return jsonResponse(body)
}
