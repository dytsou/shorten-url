// The JSON contract between the Worker and the frontend. The Worker answers
// with these shapes, and the frontend client imports the same types.
//
// Every JSON answer is either the shape named below or an ApiError with a
// non-2xx status. Form posts that the browser makes without JavaScript are
// not part of this contract; the frontend always sends
// `Accept: application/json`.

export interface ApiError {
  error: string
}

// Links -----------------------------------------------------------------------

// GET {linksPage}/api?q=&cursor=&back=
// The page of links, plus the query strings of its neighbours. A null
// neighbour means there is no such page.
export interface LinksPage {
  rows: LinkRecord[]
  pageNumber: number
  previousQuery: string | null
  nextQuery: string | null
}

// One stored link. `value` is the stored form: a plain URL for a single
// destination, or a JSON envelope for A/B and IP-rule links.
export interface LinkRecord {
  key: string
  value: string
}

// POST {linksPage}/toggle with form fields: key (and the list position).
export interface LinkToggleResult {
  key: string
  enabled: boolean
}

// POST {linksPage}/delete with form fields: key and the list position.
// previousQuery is the query of the page before, when the delete emptied
// the current page; otherwise null.
export interface LinkDeleteResult {
  key: string
  previousQuery: string | null
}

// Flagship routing switches -----------------------------------------------------

// GET {flagshipPage}/api
export interface SwitchesPage {
  switches: SwitchRecord[]
  loadError: string
}

export interface SwitchRecord {
  kind: string
  label: string
  summary: string
  forceFallback: boolean
}

// POST {flagshipPage}/switch with form fields: kind, forceFallback ("true" or "false").
export interface SwitchResult {
  notice: string
}

// Shared list-position fields ---------------------------------------------------

// The position in the links list. `q` is the key-prefix search, `cursor` is
// the KV cursor of this page, and `back` holds the cursors of earlier pages.
export interface ListPosition {
  q: string
  cursor: string
  back: string[]
}

// Error answers ------------------------------------------------------------------

export function isApiError(value: unknown): value is ApiError {
  return (
    typeof value === 'object' &&
    value !== null &&
    typeof (value as { error?: unknown }).error === 'string'
  )
}
