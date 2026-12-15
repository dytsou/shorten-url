export const HTML_PAGE_HEADERS: Record<string, string> = {
  'content-type': 'text/html;charset=UTF-8',
  'cache-control': 'no-store',
  'x-robots-tag': 'noindex',
}

export function seeOther(
  location: string,
  headers: Record<string, string> = {},
): Response {
  return new Response(null, {
    status: 303,
    headers: { Location: location, ...headers },
  })
}

export function isReadMethod(method: string): boolean {
  switch (method) {
    case 'GET':
    case 'HEAD':
      return true
    default:
      return false
  }
}
