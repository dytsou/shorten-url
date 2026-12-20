import { html } from 'hono/html'
import { parseLinkValue } from '../../../shared/link/index.ts'
import type { Draft, RuleDraft } from '../domain/draft.ts'
import { describeLink } from './describe.ts'
import { columns, grow } from './styles/form.ts'
import {
  actions,
  danger,
  disabledText,
  enabledText,
  secondary,
} from './styles/status.ts'
import { switchToggle } from './styles/switch.ts'
import type { Html } from './styles/types.ts'

export function ruleLocked(rule: RuleDraft, draft: Draft): string {
  return !rule.enabled && draft.mode === 'rules' ? 'readonly' : ''
}

export function variantRows(draft: Draft): Html[] {
  return draft.variants.map(
    (variant) =>
      html`<div class="${columns}" data-variant>
        <input
          class="${grow}"
          name="url"
          type="url"
          placeholder="https://example.com/a"
          value="${variant.url}"
        />
      </div>`,
  )
}

export function ruleRows(draft: Draft): Html[] {
  return draft.rules.map(
    (rule, index) =>
      html`<div class="${columns}" data-rule>
        <input
          class="${grow}"
          name="cidr"
          placeholder="203.0.113.0/24 or 2001:db8::/32"
          value="${rule.cidr}"
          ${ruleLocked(rule, draft)}
        />
        <input
          class="${grow}"
          name="rule_url"
          type="url"
          placeholder="https://example.com/vip"
          value="${rule.url}"
          ${ruleLocked(rule, draft)}
        />
        <span class="${switchToggle}">
          <input
            type="checkbox"
            name="rule_on"
            value="${index}"
            aria-label="IP rule ${index + 1} on"
            ${rule.enabled ? 'checked' : ''}
          />
          <span></span>
        </span>
      </div>`,
  )
}

export function linkTableRows(
  rows: Array<{ key: string; value: string }>,
  page: string,
): Html[] {
  return rows.map(({ key, value }) => {
    const described = describeLink(value)
    const editable = parseLinkValue(value).type !== 'split'
    return html`<tr>
      <td><a href="/${key}">/${key}</a></td>
      <td>
        ${described.label}<br /><span class="${described.enabled ? enabledText : disabledText}"
          >${described.enabled ? 'Enabled' : 'Disabled'}</span
        >
      </td>
      <td>${described.details}</td>
      <td class="${actions}">
        ${editable ? html`<a href="${page}?edit=${encodeURIComponent(key)}">Edit</a>` : ''}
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
