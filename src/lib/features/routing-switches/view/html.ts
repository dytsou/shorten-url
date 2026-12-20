import { escapeHtml } from '../../../shared/html.ts'

import type { SwitchKind } from '../domain/switches.ts'

export interface SwitchRow {
  kind: SwitchKind
  label: string
  summary: string
  forceFallback: boolean
}

export interface PageInput {
  page: string
  linksPage: string
  homePath: string
  switches: SwitchRow[]
  notice: string
  error: string
  loadError: string
}

function stateClassFor(loadError: string, forceFallback: boolean): string {
  if (loadError) return ''
  return forceFallback ? 'off' : 'on'
}

function stateTextFor(loadError: string, forceFallback: boolean): string {
  if (loadError) return 'Status unavailable until Flagship responds.'
  if (forceFallback)
    return 'Off. Every link of this type sends visitors to its fallback.'
  return 'On. Links route as configured.'
}

export function pageHtml({
  page,
  linksPage,
  homePath,
  switches,
  notice,
  error,
  loadError,
}: PageInput): string {
  const rows = switches
    .map(({ kind, label, summary, forceFallback }) => {
      const state = stateTextFor(loadError, forceFallback)
      const stateClass = stateClassFor(loadError, forceFallback)
      return `<section class="switch">
        <div>
          <h2>${escapeHtml(label)}</h2>
          <p class="muted">${escapeHtml(summary)}</p>
          <p class="state ${stateClass}">${escapeHtml(state)}</p>
        </div>
        <form method="post" action="${escapeHtml(page)}/switch">
          <input type="hidden" name="kind" value="${escapeHtml(kind)}" />
          <input type="hidden" name="forceFallback" value="${forceFallback ? 'false' : 'true'}" />
          <button type="submit" ${loadError ? 'disabled' : ''}>${forceFallback ? 'Switch on' : 'Switch off'}</button>
        </form>
      </section>`
    })
    .join('')
  const noticeBanner = notice
    ? `<p class="notice" role="status">${escapeHtml(notice)}</p>`
    : ''
  const errorBanner = error
    ? `<p class="error" role="alert">${escapeHtml(error)}</p>`
    : ''
  const loadErrorBanner = loadError
    ? `<p class="error" role="alert">${escapeHtml(loadError)}</p>`
    : ''
  return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <meta name="robots" content="noindex" />
    <title>Routing switches</title>
    <style>
      :root { color-scheme: light dark; font-family: system-ui, sans-serif; }
      body { margin: 0; background: #f6f6f4; color: #1c1c1a; }
      main { max-width: 760px; margin: 0 auto; padding: 24px 16px 48px; }
      a { color: inherit; }
      h1 { font-size: 1.5rem; margin: 0.5rem 0; }
      h2 { font-size: 1.1rem; margin: 0 0 4px; }
      p { line-height: 1.5; margin: 4px 0; }
      .muted { color: #6b6b65; }
      .notice { padding: 10px 12px; border-radius: 6px; background: #e4f1e6; }
      .error { padding: 10px 12px; border-radius: 6px; background: #f7dada; color: #7a1313; }
      .switch { display: flex; gap: 16px; justify-content: space-between; align-items: center; flex-wrap: wrap; background: #fff; border: 1px solid #d4d4ce; border-radius: 8px; padding: 16px; margin-top: 12px; }
      .switch form { margin: 0; }
      .state { font-weight: 600; }
      .on { color: #1d6b32; }
      .off { color: #8a1c1c; }
      button { padding: 8px 14px; font: inherit; font-weight: 600; border: 0; border-radius: 6px; background: #1c1c1a; color: #f6f6f4; cursor: pointer; }
      button[disabled] { opacity: 0.45; cursor: not-allowed; }
      @media (prefers-color-scheme: dark) {
        body { background: #161614; color: #ecece8; }
        .muted { color: #a4a49c; }
        .switch { background: #1f1f1c; border-color: #6b6b65; }
        .notice { background: #1f3a25; }
        .error { background: #4a1d1d; color: #ffd6d6; }
        .on { color: #7bd38f; }
        .off { color: #ff9a9a; }
        button { background: #ecece8; color: #161614; }
      }
    </style>
  </head>
  <body>
    <main>
      <p><a href="${escapeHtml(homePath)}">← Shorten URL</a> · <a href="${escapeHtml(linksPage)}">Short links</a></p>
      <h1>Routing switches</h1>
      <p class="muted">A switch changes routing for one kind of short link at a time. Switched off, every link of that type sends visitors to its fallback. A link you disable on the Short links page still returns 404.</p>
      ${noticeBanner}
      ${errorBanner}
      ${loadErrorBanner}
      ${rows}
    </main>
  </body>
</html>
`
}
