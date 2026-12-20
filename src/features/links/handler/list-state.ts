export interface ListState {
  q: string
  cursor: string
  back: string[]
}

// The listing position travels in the page URL and in every action form:
// the search, the cursor of this page, and the cursors of earlier pages.
export function stateFromParams(
  params: URLSearchParams,
  maxQueryLength: number,
): ListState {
  return {
    q: (params.get('q') ?? '').trim().slice(0, maxQueryLength),
    cursor: params.get('cursor') ?? '',
    back: params.getAll('back'),
  }
}

export function listQuery(state: ListState): string {
  const params = new URLSearchParams()
  if (state.q) params.set('q', state.q)
  if (state.cursor) params.set('cursor', state.cursor)
  for (const entry of state.back) params.append('back', entry)
  const query = params.toString()
  return query ? `?${query}` : ''
}

export function previousState(state: ListState): ListState | null {
  if (state.back.length === 0) return null
  return {
    q: state.q,
    cursor: state.back[state.back.length - 1] ?? '',
    back: state.back.slice(0, -1),
  }
}

export function nextState(
  state: ListState,
  nextCursor: string,
): ListState | null {
  if (!nextCursor) return null
  return { q: state.q, cursor: nextCursor, back: [...state.back, state.cursor] }
}
