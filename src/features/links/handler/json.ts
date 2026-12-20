const NO_STORE = { 'cache-control': 'no-store' }

// A JSON answer that browsers and caches must not keep.
export function jsonResponse<T>(
  body: T,
  status = 200,
  headers: Record<string, string> = NO_STORE,
): Response {
  return Response.json(body, { status, headers })
}
