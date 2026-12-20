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
    list({
      limit = 1000,
      cursor = '',
      prefix = '',
    }: {
      limit?: number
      cursor?: string
      prefix?: string
    } = {}) {
      const names = [...rows.keys()].filter((name) => name.startsWith(prefix))
      const start = cursor ? Number(cursor) : 0
      const end = start + limit
      const done = end >= names.length
      return Promise.resolve({
        keys: names.slice(start, end).map((name) => ({ name })),
        list_complete: done,
        cursor: done ? '' : String(end),
      })
    },
  } as unknown as LinksKv
}
