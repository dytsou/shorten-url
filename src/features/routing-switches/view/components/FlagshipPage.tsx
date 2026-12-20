import type { JSX } from 'hono/jsx/jsx-runtime'
import { raw } from 'hono/utils/html'
import { flagshipStyles } from '../styles.ts'
import type { PageInput } from '../types.ts'
import { StatusBanners } from './StatusBanners.tsx'
import { SwitchCard } from './SwitchCard.tsx'

export function FlagshipPage({
  page,
  linksPage,
  homePath,
  switches,
  notice,
  error,
  loadError,
}: PageInput): JSX.Element {
  return (
    <html lang="en">
      <head>
        <meta charset="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <meta name="robots" content="noindex" />
        <title>Routing switches</title>
        <style>{raw(flagshipStyles)}</style>
      </head>
      <body>
        <main>
          <p>
            <a href={homePath}>← Shorten URL</a> ·{' '}
            <a href={linksPage}>Short links</a>
          </p>
          <h1>Routing switches</h1>
          <p class="muted">
            A switch changes routing for one kind of short link at a time.
            Switched off, every link of that type sends visitors to its
            fallback. A link you disable on the Short links page still returns
            404.
          </p>
          <StatusBanners notice={notice} error={error} loadError={loadError} />
          {switches.map((row) => (
            <SwitchCard
              key={row.kind}
              row={row}
              page={page}
              loadError={loadError}
            />
          ))}
        </main>
      </body>
    </html>
  )
}
