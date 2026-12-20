export type LinksKv = KVNamespace & { rows: Map<string, string> }

export function createLinksKv(initial: Record<string, string> = {}): LinksKv {
  const rows = new Map(Object.entries(initial))
  return {
    rows,
    get(key: string) {
      return Promise.resolve(rows.has(key) ? (rows.get(key) ?? null) : null)
    },
    put(key: string, value: string) {
      rows.set(key, value)
      return Promise.resolve()
    },
    delete(key: string) {
      rows.delete(key)
      return Promise.resolve()
    },
    list({ limit = 1000 }: { limit?: number } = {}) {
      const keys = [...rows.keys()].slice(0, limit).map((name) => ({ name }))
      return Promise.resolve({ keys, list_complete: true, cursor: '' })
    },
  } as unknown as LinksKv
}
