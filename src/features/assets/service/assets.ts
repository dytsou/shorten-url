import { z } from 'zod'
import type { WorkerEnv } from '../../../shared/types.ts'

const ROOT_ASSET_PATHS = new Set([
  '/favicon.ico',
  '/favicon.svg',
  '/index.html',
  '/manifest.webmanifest',
  '/robots.txt',
  '/social-preview.png',
])
const ASSET_PREFIX = '/assets/'

function unavailableResponse(): Response {
  return new Response('Frontend assets are unavailable', {
    status: 503,
    headers: { 'content-type': 'text/plain;charset=UTF-8' },
  })
}

const safeAssetSegments = z.string().refine((pathname) => {
  let decoded = pathname
  try {
    for (let index = 0; index < 2; index += 1) {
      const next = decodeURIComponent(decoded)
      if (next === decoded) break
      decoded = next
    }
  } catch {
    return false
  }
  if (
    decoded.includes('%') ||
    decoded.includes('\0') ||
    decoded.includes('\\')
  ) {
    return false
  }
  return decoded
    .split('/')
    .slice(2)
    .every(
      (segment) =>
        Boolean(segment) &&
        segment !== '.' &&
        segment !== '..' &&
        !segment.startsWith('.'),
    )
})

const frontendAssetPath = z
  .string()
  .startsWith(ASSET_PREFIX)
  .refine((candidate) => candidate !== ASSET_PREFIX)
  .pipe(safeAssetSegments)

export function isFrontendAssetPath(
  pathname: string | null | undefined,
): boolean {
  const candidate = String(pathname || '')
  if (ROOT_ASSET_PATHS.has(candidate)) return true
  return frontendAssetPath.safeParse(candidate).success
}

function requestForAsset(request: Request, pathname: string): Request {
  const url = new URL(request.url)
  url.pathname = pathname
  return new Request(url, request)
}

export async function fetchFrontendAsset(
  env: WorkerEnv,
  request: Request,
  pathname = '/',
): Promise<Response> {
  if (typeof env?.ASSETS?.fetch !== 'function') return unavailableResponse()

  try {
    return await env.ASSETS.fetch(requestForAsset(request, pathname))
  } catch {
    return unavailableResponse()
  }
}
