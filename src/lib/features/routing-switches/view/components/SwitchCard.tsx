import type { JSX } from 'hono/jsx/jsx-runtime'
import type { SwitchRow } from '../types.ts'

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

export function SwitchCard({
  row,
  page,
  loadError,
}: {
  row: SwitchRow
  page: string
  loadError: string
}): JSX.Element {
  const { kind, label, summary, forceFallback } = row
  return (
    <section class="switch">
      <div>
        <h2>{label}</h2>
        <p class="muted">{summary}</p>
        <p class={`state ${stateClassFor(loadError, forceFallback)}`}>
          {stateTextFor(loadError, forceFallback)}
        </p>
      </div>
      <form method="post" action={`${page}/switch`}>
        <input type="hidden" name="kind" value={kind} />
        <input
          type="hidden"
          name="forceFallback"
          value={forceFallback ? 'false' : 'true'}
        />
        <button type="submit" disabled={Boolean(loadError)}>
          {forceFallback ? 'Switch on' : 'Switch off'}
        </button>
      </form>
    </section>
  )
}
