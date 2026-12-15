export function createLinksKv(initial = {}) {
  const rows = new Map(Object.entries(initial));
  return {
    rows,
    async get(key) {
      return rows.has(key) ? rows.get(key) : null;
    },
    async put(key, value) {
      rows.set(key, value);
    },
    async delete(key) {
      rows.delete(key);
    },
    async list({ limit = 1000 } = {}) {
      const keys = [...rows.keys()].slice(0, limit).map((name) => ({ name }));
      return { keys, list_complete: true, cursor: "" };
    },
  };
}
