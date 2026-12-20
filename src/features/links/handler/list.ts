import { authorizeRequest } from '../../../middleware/auth.ts'
import type { LinksPage } from '../../../shared/api-contract.ts'
import type { WorkerEnv } from '../../../shared/types.ts'
import { LINK_QUERY_MAX_LENGTH } from '../service/admin.ts'
import { READ_GRANT } from './constants.ts'
import type { LinksContext } from './context.ts'
import { jsonResponse } from './json.ts'
import {
  listQuery,
  nextState,
  previousState,
  stateFromParams,
} from './list-state.ts'

// One page of links as JSON. The browser keeps the position in its URL and
// asks for the query strings of the neighbouring pages.
export async function listApi(
  ctx: LinksContext,
  request: Request,
  env: WorkerEnv,
  url: URL,
): Promise<Response> {
  const auth = await authorizeRequest(request, env, READ_GRANT)
  if (!auth.ok) {
    return jsonResponse({ error: 'Sign in to view links.' }, 401)
  }
  const state = stateFromParams(url.searchParams, LINK_QUERY_MAX_LENGTH)
  const listing = await ctx.admin.listLinks({
    cursor: state.cursor,
    prefix: state.q,
  })
  const previous = previousState(state)
  const next = nextState(state, listing.nextCursor)
  const body: LinksPage = {
    rows: listing.rows,
    pageNumber: state.back.length + 1,
    previousQuery: previous ? listQuery(previous) : null,
    nextQuery: next ? listQuery(next) : null,
  }
  return jsonResponse(body, 200, { 'cache-control': 'private, max-age=60' })
}
