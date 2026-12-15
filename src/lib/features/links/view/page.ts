import { Style } from 'hono/css'
import { html } from 'hono/html'
import { HtmlEscapedCallbackPhase, resolveCallback } from 'hono/utils/html'
import type { Draft } from '../domain/draft.ts'
import { linkFormSection } from './form-section.ts'
import {
  linkTableRows,
  remainingWeight,
  ruleRows,
  variantRows,
} from './rows.ts'
import { fallbackScript } from './script.ts'
import { pageStyles } from './styles/page.ts'
import { errorBox, muted, noticeBox } from './styles/status.ts'

export interface PageInput {
  page: string
  homePath: string
  draft: Draft
  editing: boolean
  rows: Array<{ key: string; value: string }>
  nextCursor: string
  notice: string
  error: string
}

export async function pageHtml({
  page,
  homePath,
  draft,
  editing,
  rows,
  nextCursor,
  notice,
  error,
}: PageInput): Promise<string> {
  const formSection = linkFormSection({
    page,
    draft,
    editing,
    variantRowItems: variantRows(draft),
    ruleRowItems: ruleRows(draft),
    remaining: remainingWeight(draft),
  })
  const tableRows = linkTableRows(rows, page)
  const noticeBanner = notice
    ? html`<p class="${noticeBox}" role="status">${notice}</p>`
    : ''
  const errorBanner = error
    ? html`<p class="${errorBox}" role="alert">${error}</p>`
    : ''
  const nextPageLink = nextCursor
    ? html`<p><a href="${page}?cursor=${encodeURIComponent(nextCursor)}">Next page →</a></p>`
    : ''
  return resolveCallback(
    await html`<!doctype html>
      <html lang="en">
        <head>
          <meta charset="utf-8" />
          <meta name="viewport" content="width=device-width, initial-scale=1" />
          <meta name="robots" content="noindex" />
          <title>Short links</title>
          ${Style()} ${pageStyles}
        </head>
        <body>
          <main>
            <p><a href="${homePath}">← Shorten URL</a></p>
            <h1>Short links</h1>
            <p class="${muted}">Changes can take about a minute to reach every location.</p>
            ${noticeBanner}
            ${errorBanner}
            ${formSection}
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
                        <td colspan="4" class="${muted}">No links yet.</td>
                      </tr>`
                }
              </tbody>
            </table>
            ${nextPageLink}
          </main>
          ${fallbackScript}
        </body>
      </html> `,
    HtmlEscapedCallbackPhase.Stringify,
    false,
    {},
  )
}
