import type { JSX } from 'hono/jsx/jsx-runtime'
import { describeLink } from '../describe.tsx'
import type { ListState } from '../list-state.ts'
import { actions } from '../styles/status.ts'
import { LinkActions } from './LinkActions.tsx'
import { LinkDestinations } from './LinkDestinations.tsx'

export function LinkRow({
  entryKey,
  value,
  page,
  state,
}: {
  entryKey: string
  value: string
  page: string
  state: ListState
}): JSX.Element {
  const described = describeLink(value)
  return (
    <tr data-enabled={described.enabled ? 'true' : 'false'}>
      <td>
        <a href={`/${entryKey}`}>/{entryKey}</a>
        <br />
        <span data-status={described.enabled ? 'enabled' : 'disabled'}>
          {described.enabled ? 'Enabled' : 'Disabled'}
        </span>
      </td>
      <td>
        <LinkDestinations tag={described.tag} body={described.body} />
      </td>
      <td class={actions}>
        <LinkActions
          entryKey={entryKey}
          enabled={described.enabled}
          page={page}
          state={state}
        />
      </td>
    </tr>
  )
}
