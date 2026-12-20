import { html } from 'hono/html'
import { describeLink } from './describe.ts'
import { actions, danger, secondary, typeTag } from './styles/status.ts'
import type { Html } from './styles/types.ts'

export function linkTableRows(
  rows: Array<{ key: string; value: string }>,
  page: string,
): Html[] {
  return rows.map(({ key, value }) => {
    const described = describeLink(value)
    const state = described.enabled ? 'enabled' : 'disabled'
    return html`<tr data-enabled="${described.enabled ? 'true' : 'false'}">
      <td>
        <a href="/${key}">/${key}</a><br />
        <span data-status="${state}">${described.enabled ? 'Enabled' : 'Disabled'}</span>
      </td>
      <td>
        ${described.tag ? html`<span class="${typeTag}">${described.tag}</span><br />` : ''}
        ${described.details}
      </td>
      <td class="${actions}">
        <form method="post" action="${page}/toggle" data-toggle>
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
