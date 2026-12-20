import { html } from 'hono/html'
import { describeLink } from './describe.ts'
import { actions, danger, secondary, typeTag } from './styles/status.ts'
import type { Html } from './styles/types.ts'

export interface ListState {
  q: string
  cursor: string
  back: string[]
}

// Hidden fields that carry the search and page trail through each action.
function stateInputs(state: ListState): Html {
  return html`${state.q ? html`<input type="hidden" name="q" value="${state.q}" />` : ''}
  ${state.cursor ? html`<input type="hidden" name="cursor" value="${state.cursor}" />` : ''}
  ${state.back.map((entry) => html`<input type="hidden" name="back" value="${entry}" />`)}`
}

export function linkTableRows(
  rows: Array<{ key: string; value: string }>,
  page: string,
  state: ListState,
): Html[] {
  const hidden = stateInputs(state)
  return rows.map(({ key, value }) => {
    const described = describeLink(value)
    const status = described.enabled ? 'enabled' : 'disabled'
    return html`<tr data-enabled="${described.enabled ? 'true' : 'false'}">
      <td>
        <a href="/${key}">/${key}</a><br />
        <span data-status="${status}">${described.enabled ? 'Enabled' : 'Disabled'}</span>
      </td>
      <td>
        ${described.tag ? html`<span class="${typeTag}">${described.tag}</span><br />` : ''}
        ${described.details}
      </td>
      <td class="${actions}">
        <form method="post" action="${page}/toggle" data-toggle>
          <input type="hidden" name="key" value="${key}" />
          ${hidden}
          <button type="submit" class="${secondary}">
            ${described.enabled ? 'Disable' : 'Enable'}
          </button>
        </form>
        <form method="post" action="${page}/delete" data-delete>
          <input type="hidden" name="key" value="${key}" />
          ${hidden}
          <button type="submit" class="${danger}">Delete</button>
        </form>
      </td>
    </tr>`
  })
}
