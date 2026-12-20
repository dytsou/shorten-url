import { type Mock, vi } from 'vitest'
import type { WorkerEnv } from '../../src/lib/shared/types.ts'

export const tracing = {
  enterSpan<T>(
    _name: string,
    callback: (span: { isTraced: boolean; setAttribute(): void }) => T,
  ): T {
    return callback({ isTraced: false, setAttribute() {} })
  },
}

export function createAssetsBinding(routes: Record<string, Response> = {}): {
  calls: Request[]
  fetch: Mock
} {
  const calls: Request[] = []
  return {
    calls,
    fetch: vi.fn((request: Request) => {
      calls.push(request)
      const response = routes[new URL(request.url).pathname]
      return Promise.resolve(
        response ? response.clone() : new Response('missing', { status: 404 }),
      )
    }),
  }
}

export function createWorkerEnvironment({
  assets,
  links,
  flags,
  ...overrides
}: { assets?: unknown; links?: unknown; flags?: unknown } & Record<
  string,
  unknown
> = {}): WorkerEnv {
  return {
    ...(assets ? { ASSETS: assets } : {}),
    LINKS: links || { get: vi.fn().mockResolvedValue(null), put: vi.fn() },
    ...(flags ? { FLAGS: flags } : {}),
    ...overrides,
  } as unknown as WorkerEnv
}
