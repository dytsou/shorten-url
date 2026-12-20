import { Style } from 'hono/css'
import type { JSX } from 'hono/jsx/jsx-runtime'
import type { ListState } from '../list-state.ts'
import { pageStyles } from '../styles/page.ts'
import { muted } from '../styles/status.ts'
import { FlashBanners, ToastRegions } from './Banners.tsx'
import { LinksTable } from './LinksTable.tsx'
import { Pager } from './Pager.tsx'
import { SearchForm } from './SearchForm.tsx'
import { ToggleScript } from './ToggleScript.tsx'

export function ListPage({
  homePath,
  page,
  q,
  pageNumber,
  previousHref,
  nextHref,
  rows,
  state,
  notice,
  error,
}: {
  homePath: string
  page: string
  q: string
  pageNumber: number
  previousHref: string
  nextHref: string
  rows: Array<{ key: string; value: string }>
  state: ListState
  notice: string
  error: string
}): JSX.Element {
  const emptyText = q ? 'No links match this search.' : 'No links yet.'
  return (
    <html lang="en">
      <head>
        <meta charset="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <meta name="robots" content="noindex" />
        <title>Short links</title>
        {nextHref ? <link rel="prefetch" href={nextHref} /> : null}
        <Style />
        {pageStyles}
      </head>
      <body>
        <main>
          <p>
            <a href={homePath}>← Shorten URL</a>
          </p>
          <h1>Short links</h1>
          <p class={muted}>
            View, enable, disable, or delete links. Search by key prefix. Create
            links on the Shorten URL page. Changes can take about a minute to
            reach every location.
          </p>
          <FlashBanners notice={notice} error={error} />
          <ToastRegions />
          <SearchForm page={page} q={q} />
          <h2>Existing links</h2>
          <LinksTable
            rows={rows}
            page={page}
            state={state}
            emptyText={emptyText}
          />
          <Pager
            previousHref={previousHref}
            nextHref={nextHref}
            pageNumber={pageNumber}
          />
        </main>
        <ToggleScript />
      </body>
    </html>
  )
}
