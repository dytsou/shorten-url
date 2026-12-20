import type { JSX } from 'hono/jsx/jsx-runtime'
import type { ListState } from '../list-state.ts'
import { muted } from '../styles/status.ts'
import { LinkRow } from './LinkRow.tsx'

export function LinksTable({
  rows,
  page,
  state,
  emptyText,
}: {
  rows: Array<{ key: string; value: string }>
  page: string
  state: ListState
  emptyText: string
}): JSX.Element {
  return (
    <table>
      <thead>
        <tr>
          <th>Key</th>
          <th>Destinations</th>
          <th></th>
        </tr>
      </thead>
      <tbody>
        {rows.length ? (
          rows.map((row) => (
            <LinkRow
              key={row.key}
              entryKey={row.key}
              value={row.value}
              page={page}
              state={state}
            />
          ))
        ) : (
          <tr>
            <td colspan={3} class={muted}>
              {emptyText}
            </td>
          </tr>
        )}
      </tbody>
    </table>
  )
}
