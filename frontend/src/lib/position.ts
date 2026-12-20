// The list position (search and page trail) is read from the page URL, and
// sent back with every key action.
export function positionForm(key: string, search: string): FormData {
  const params = new URLSearchParams(search)
  const fields = new FormData()
  fields.set('key', key)
  const q = params.get('q')
  const cursor = params.get('cursor')
  if (q) fields.set('q', q)
  if (cursor) fields.set('cursor', cursor)
  for (const entry of params.getAll('back')) fields.append('back', entry)
  return fields
}
