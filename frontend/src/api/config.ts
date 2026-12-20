import { z } from 'zod'
import { stripTrailingSlashes } from '../lib/path.ts'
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

const HTTP_PROTOCOLS: ReadonlySet<string> = new Set(['http:', 'https:'])

const WORKER_ORIGIN_CHECK = z.string().refine((value) => {
  try {
    const url = new URL(value)
    return (
      HTTP_PROTOCOLS.has(url.protocol) &&
      !url.username &&
      !url.password &&
      url.pathname === '/' &&
      !url.search &&
      !url.hash
    )
  } catch {
    return false
  }
})

const PATH_BASE = 'https://shorten-url.invalid'

const PAGE_PATH_CHECK = z
  .string()
  .startsWith('/')
  .refine((candidate) => {
    try {
      const url = new URL(candidate, PATH_BASE)
      return !url.search && !url.hash
    } catch {
      return false
    }
  })

export function normalizeOrigin(value: string, fallback: string): string {
  if (!value) return fallback
  return WORKER_ORIGIN_CHECK.safeParse(value).success
    ? new URL(value).origin
    : fallback
}

export function normalizePath(value: unknown, fallback = '/'): string {
  const candidate = typeof value === 'string' ? value.trim() : ''
  if (!PAGE_PATH_CHECK.safeParse(candidate).success) return fallback
  return stripTrailingSlashes(new URL(candidate, PATH_BASE).pathname)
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
