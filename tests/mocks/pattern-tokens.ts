import { createAuthPattern } from '../../src/lib/middleware/auth.ts'
import type { WorkerEnv } from '../../src/lib/shared/types.ts'

export const TEST_PATTERN_SECRET = 'test-pattern-secret-0123456789abcdef'

export type TokenKv = KVNamespace & { rows: Map<string, string> }

export function createTokenKv(): TokenKv {
  const rows = new Map<string, string>()
  return {
    rows,
    get(key: string, type?: string) {
      const value = rows.get(key)
      if (value === undefined) return Promise.resolve(null)
      return Promise.resolve(type === 'json' ? JSON.parse(value) : value)
    },
    put(key: string, value: string) {
      rows.set(key, value)
      return Promise.resolve()
    },
    delete(key: string) {
      rows.delete(key)
      return Promise.resolve()
    },
    list({ prefix }: { prefix: string }) {
      const keys = [...rows.keys()].filter((key) => key.startsWith(prefix))
      return Promise.resolve({
        keys: keys.map((name) => ({ name })),
        list_complete: true,
      })
    },
  } as unknown as TokenKv
}

export function createAuthEnv(overrides: Partial<WorkerEnv> = {}): WorkerEnv {
  return {
    PATTERN_SECRET: TEST_PATTERN_SECRET,
    TOKENS: createTokenKv(),
    ...overrides,
  }
}

export async function mintToken(
  env: WorkerEnv,
  role = 'member',
): Promise<string> {
  const pattern = await createAuthPattern(env)
  const { token } = (await pattern.mintRoot({ role })) as { token: string }
  return token
}

export function bearerHeaders(token: string): Record<string, string> {
  return { Authorization: `Bearer ${token}` }
}
