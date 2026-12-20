import { html } from 'hono/html'
import { describeLink } from './describe.ts'
import {
  actions,
  danger,
  disabledText,
  enabledText,
  secondary,
} from './styles/status.ts'
import type { Html } from './styles/types.ts'

export function linkTableRows(
  rows: Array<{ key: string; value: string }>,
  page: string,
): Html[] {
  return rows.map(({ key, value }) => {
    const described = describeLink(value)
    return html`<tr>
      <td><a href="/${key}">/${key}</a></td>
      <td>
        ${described.label}<br /><span class="${described.enabled ? enabledText : disabledText}"
          >${described.enabled ? 'Enabled' : 'Disabled'}</span
        >
      </td>
      <td>${described.details}</td>
      <td class="${actions}">
        <form method="post" action="${page}/toggle">
          <input type="hidden" name="key" value="${key}" />
          <button type="submit" class="${secondary}">
            ${described.enabled ? 'Disable' : 'Enable'}
          </button>
        </form>
        <form method="post" action="${page}/delete">
          <input type="hidden" name="key" value="${key}" />
          <button type="submit" class="${danger}">Delete</button>
        </form>
      </td>
    </tr>`
  })
}
