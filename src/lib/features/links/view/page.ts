import { Style } from 'hono/css'
import { html } from 'hono/html'
import { HtmlEscapedCallbackPhase, resolveCallback } from 'hono/utils/html'
import { linkTableRows } from './rows.ts'
import { pageStyles } from './styles/page.ts'
import { errorBox, muted, noticeBox, toast } from './styles/status.ts'
import type { Html } from './styles/types.ts'

// Enable and disable run in the background: the row is updated in place and
// the page is not reloaded. Without JavaScript the forms still redirect.
const toggleScript: Html = html`<script>
  (() => {
    const notice = document.getElementById("toggle-notice");
    const problem = document.getElementById("toggle-error");
    let timer = null;
    const report = (text, isError) => {
      clearTimeout(timer);
      notice.textContent = isError ? "" : text;
      notice.hidden = isError || !text;
      problem.textContent = isError ? text : "";
      problem.hidden = !isError || !text;
      if (text) {
        timer = setTimeout(() => {
          notice.hidden = true;
          problem.hidden = true;
        }, 4000);
      }
    };
    const body = document.querySelector("tbody");
    const showEmptyIfNeeded = () => {
      if (!body.querySelector("tr")) {
        body.insertAdjacentHTML("beforeend", '<tr data-empty><td colspan="3">No links left on this page.</td></tr>');
      }
    };
    document.addEventListener("submit", async (event) => {
      const form = event.target;
      if (!(form instanceof HTMLFormElement)) return;
      const isToggle = form.hasAttribute("data-toggle");
      const isDelete = form.hasAttribute("data-delete");
      if (!isToggle && !isDelete) return;
      event.preventDefault();
      const row = form.closest("tr");
      const request = {
        method: "POST",
        body: new FormData(form),
        headers: { Accept: "application/json" },
        credentials: "same-origin",
      };
      if (isDelete) {
        const parent = row.parentNode;
        const next = row.nextSibling;
        row.remove();
        body.querySelector("[data-empty]")?.remove();
        showEmptyIfNeeded();
        report("", false);
        try {
          const response = await fetch(form.action, request);
          const data = await response.json().catch(() => null);
          if (!response.ok || !data) {
            throw new Error((data && data.error) || "The link could not be deleted.");
          }
          if (data.previous) {
            window.location.assign(data.previous);
            return;
          }
          report("Deleted /" + data.key + ".", false);
        } catch (error) {
          body.querySelector("[data-empty]")?.remove();
          parent.insertBefore(row, next);
          report(error.message, true);
        }
        return;
      }
      const button = form.querySelector("button");
      button.disabled = true;
      report("", false);
      try {
        const response = await fetch(form.action, request);
        const data = await response.json().catch(() => null);
        if (!response.ok || !data) {
          throw new Error((data && data.error) || "The link could not be changed.");
        }
        row.dataset.enabled = data.enabled ? "true" : "false";
        const status = row.querySelector("[data-status]");
        status.dataset.status = data.enabled ? "enabled" : "disabled";
        status.textContent = data.enabled ? "Enabled" : "Disabled";
        button.textContent = data.enabled ? "Disable" : "Enable";
        report((data.enabled ? "Enabled /" : "Disabled /") + data.key + ".", false);
      } catch (error) {
        report(error.message, true);
      } finally {
        button.disabled = false;
      }
    });
  })();
</script>`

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
  const tableRows = linkTableRows(rows, page, { q, cursor, back })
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
            <p id="toggle-notice" role="status" class="${noticeBox} ${toast}" hidden></p>
            <p id="toggle-error" role="alert" class="${errorBox} ${toast}" hidden></p>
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
                  <th>Destinations</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                ${
                  tableRows.length
                    ? tableRows
                    : html`<tr>
                        <td colspan="3" class="${muted}">${emptyText}</td>
                      </tr>`
                }
              </tbody>
            </table>
            ${pager}
          </main>
          ${toggleScript}
        </body>
      </html> `,
    HtmlEscapedCallbackPhase.Stringify,
    false,
    {},
  )
}
