import type { JSX } from 'hono/jsx/jsx-runtime'

export function SearchForm({
  page,
  q,
}: {
  page: string
  q: string
}): JSX.Element {
  return (
    <search>
      <form method="get" action={page}>
        <label for="q">Search by key</label>
        <input
          id="q"
          name="q"
          type="search"
          value={q}
          placeholder="promo"
          maxlength={50}
        />
        <button type="submit">Search</button>
        {q ? <a href={page}>Clear</a> : null}
      </form>
    </search>
  )
}
