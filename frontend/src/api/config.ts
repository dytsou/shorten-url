import type { DocumentRefLike, FrontendConfig, WindowRefLike } from './types.ts'

export const DEFAULT_SHORTEN_PATH = '/'

export const FALLBACK_ORIGIN = 'http://localhost'

declare const __SHORTEN_API_PATH__: unknown

export function firstNonEmpty(...values: Array<unknown>): string {
  const found = values.find(
    (value) => typeof value === 'string' && value.trim(),
  )
  return typeof found === 'string' ? found.trim() : ''
}

export function readMeta(
  documentRef: DocumentRefLike | undefined,
  name: string,
): string {
  const element = documentRef?.querySelector?.(`meta[name="${name}"]`)
  return element?.getAttribute?.('content')?.trim() || ''
}

export function readEnv(env: Record<string, unknown>, key: string): string {
  const value = env[key]
  return typeof value === 'string' ? value.trim() : ''
}

export function normalizeOrigin(value: string, fallback: string): string {
  if (!value) return fallback

  try {
    const url = new URL(value)
    if (
      !['http:', 'https:'].includes(url.protocol) ||
      url.username ||
      url.password ||
      url.pathname !== '/' ||
      url.search ||
      url.hash
    ) {
      return fallback
    }
    return url.origin
  } catch {
    return fallback
  }
}

export function stripTrailingSlashes(pathname: string): string {
  let end = pathname.length
  while (end > 0 && pathname[end - 1] === '/') end -= 1
  return pathname.slice(0, end) || '/'
}

export function normalizePath(value: unknown, fallback = '/'): string {
  const candidate = String(value || '').trim()
  if (!candidate?.startsWith('/')) return fallback

  try {
    const url = new URL(candidate, 'https://shorten-url.invalid')
    if (url.search || url.hash) return fallback
    return stripTrailingSlashes(url.pathname)
  } catch {
    return fallback
  }
}

export function buildShortenPath(): string {
  return typeof __SHORTEN_API_PATH__ === 'string' ? __SHORTEN_API_PATH__ : ''
}

export function ambientWindow(): WindowRefLike | undefined {
  return (globalThis as { window?: WindowRefLike }).window
}

export function ambientDocument(): DocumentRefLike | undefined {
  return (globalThis as { document?: DocumentRefLike }).document
}

export function ambientEnv(): Record<string, unknown> {
  return (
    (import.meta as ImportMeta & { env?: Record<string, unknown> }).env ?? {}
  )
}

export function createFrontendConfig({
  windowRef = ambientWindow(),
  documentRef = ambientDocument(),
  env = ambientEnv(),
}: {
  windowRef?: WindowRefLike
  documentRef?: DocumentRefLike
  env?: Record<string, unknown>
} = {}): FrontendConfig {
  const currentOrigin = windowRef?.location?.origin || FALLBACK_ORIGIN
  const configuredOrigin = firstNonEmpty(
    readEnv(env, 'VITE_WORKER_ORIGIN'),
    readMeta(documentRef, 'shorten-url-worker-origin'),
  )
  const pathname = windowRef?.location?.pathname || '/'
  const currentPath = normalizePath(pathname, '/')
  const defaultHomePath = configuredOrigin ? '/' : currentPath
  const homePath = normalizePath(
    firstNonEmpty(
      readEnv(env, 'VITE_WORKER_HOME_PATH'),
      readMeta(documentRef, 'shorten-url-home-path'),
    ),
    defaultHomePath,
  )
  const shortenApiPath = normalizePath(
    firstNonEmpty(
      readEnv(env, 'VITE_WORKER_SHORTEN_PATH'),
      buildShortenPath(),
      readMeta(documentRef, 'shorten-url-shorten-path'),
    ),
    homePath,
  )
  const workerOrigin = normalizeOrigin(configuredOrigin, currentOrigin)

  return {
    workerOrigin,
    workerOriginConfigured: Boolean(configuredOrigin),
    homePath,
    shortenApiPath,
  }
}

export function workerUrl(
  path: string,
  config?: Partial<Pick<FrontendConfig, 'workerOrigin'>>,
): string {
  const workerOrigin = config?.workerOrigin || FALLBACK_ORIGIN
  const normalizedPath = normalizePath(path, '/')
  return new URL(normalizedPath, `${workerOrigin}/`).href
}
