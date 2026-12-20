import { Style } from 'hono/css'
import { html } from 'hono/html'
import { HtmlEscapedCallbackPhase, resolveCallback } from 'hono/utils/html'
import { linkTableRows } from './rows.ts'
import { pageStyles } from './styles/page.ts'
import { errorBox, muted, noticeBox } from './styles/status.ts'

export interface PageInput {
  page: string
  homePath: string
  q: string
  cursor: string
  back: string[]
  rows: Array<{ key: string; value: string }>
  nextCursor: string
  notice: string
  error: string
}

interface ListState {
  q: string
  cursor: string
  back: string[]
}

// `back` holds the cursors of earlier pages, so "Previous" needs no server state.
export function listHref(page: string, state: ListState): string {
  const params = new URLSearchParams()
  if (state.q) params.set('q', state.q)
  if (state.cursor) params.set('cursor', state.cursor)
  for (const entry of state.back) params.append('back', entry)
  const query = params.toString()
  return query ? `${page}?${query}` : page
}

export async function pageHtml({
  page,
  homePath,
  q,
  cursor,
  back,
  rows,
  nextCursor,
  notice,
  error,
}: PageInput): Promise<string> {
  const tableRows = linkTableRows(rows, page)
  const noticeBanner = notice
    ? html`<p class="${noticeBox}" role="status">${notice}</p>`
    : ''
  const errorBanner = error
    ? html`<p class="${errorBox}" role="alert">${error}</p>`
    : ''
  const previousHref = back.length
    ? listHref(page, {
        q,
        cursor: back[back.length - 1] ?? '',
        back: back.slice(0, -1),
      })
    : ''
  const nextHref = nextCursor
    ? listHref(page, { q, cursor: nextCursor, back: [...back, cursor] })
    : ''
  const pager = html`<nav aria-label="Pagination">
    ${previousHref ? html`<a href="${previousHref}">← Previous</a>` : ''}
    <span class="${muted}">Page ${back.length + 1}</span>
    ${nextHref ? html`<a href="${nextHref}">Next →</a>` : ''}
  </nav>`
  const emptyText = q ? 'No links match this search.' : 'No links yet.'
  return resolveCallback(
    await html`<!doctype html>
      <html lang="en">
        <head>
          <meta charset="utf-8" />
          <meta name="viewport" content="width=device-width, initial-scale=1" />
          <meta name="robots" content="noindex" />
          <title>Short links</title>
          ${nextHref ? html`<link rel="prefetch" href="${nextHref}" />` : ''}
          ${Style()} ${pageStyles}
        </head>
        <body>
          <main>
            <p><a href="${homePath}">← Shorten URL</a></p>
            <h1>Short links</h1>
            <p class="${muted}">
              View, enable, disable, or delete links. Search by key prefix. Create links on the
              Shorten URL page. Changes can take about a minute to reach every location.
            </p>
            ${noticeBanner}
            ${errorBanner}
            <form method="get" action="${page}" role="search">
              <label for="q">Search by key</label>
              <input id="q" name="q" type="search" value="${q}" placeholder="promo" maxlength="50" />
              <button type="submit">Search</button>
              ${q ? html`<a href="${page}">Clear</a>` : ''}
            </form>
            <h2>Existing links</h2>
            <table>
              <thead>
                <tr>
                  <th>Key</th>
                  <th>Type</th>
                  <th>Destinations</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                ${
                  tableRows.length
                    ? tableRows
                    : html`<tr>
                        <td colspan="4" class="${muted}">${emptyText}</td>
                      </tr>`
                }
              </tbody>
            </table>
            ${pager}
          </main>
        </body>
      </html> `,
    HtmlEscapedCallbackPhase.Stringify,
    false,
    {},
  )
}
