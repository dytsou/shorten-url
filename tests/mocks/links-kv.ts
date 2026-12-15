export type LinksKv = KVNamespace & { rows: Map<string, string> }

export function createLinksKv(initial: Record<string, string> = {}): LinksKv {
  const rows = new Map(Object.entries(initial))
  return {
    rows,
    async get(key: string) {
      return rows.has(key) ? (rows.get(key) ?? null) : null
    },
    async put(key: string, value: string) {
      rows.set(key, value)
    },
    async delete(key: string) {
      rows.delete(key)
    },
    async list({ limit = 1000 }: { limit?: number } = {}) {
      const keys = [...rows.keys()].slice(0, limit).map((name) => ({ name }))
      return { keys, list_complete: true, cursor: '' }
    },
  } as unknown as LinksKv
}
