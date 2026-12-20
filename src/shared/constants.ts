export const SLUG_PATTERN: RegExp = /^[a-zA-Z0-9\-_]+$/
export const URL_PATTERN: RegExp =
  /http(s)?:\/\/([\w-]+\.)+[\w-]+(\/[\w- ./?%&=]*)?/

export const HTTP_PROTOCOLS: ReadonlySet<string> = new Set(['http:', 'https:'])
