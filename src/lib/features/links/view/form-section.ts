import { html } from 'hono/html'
import type { Draft } from '../domain/draft.ts'
import { card, columnHead, grow, linkForm, switchHead } from './styles/form.ts'
import { buttons, muted, secondary } from './styles/status.ts'
import type { Html } from './styles/types.ts'

export interface FormSectionInput {
  page: string
  draft: Draft
  editing: boolean
  variantRowItems: Html[]
  ruleRowItems: Html[]
}

export function linkFormSection({
  page,
  draft,
  editing,
  variantRowItems,
  ruleRowItems,
}: FormSectionInput): Html {
  const heading = editing ? `Edit /${draft.key}` : 'New short link'
  return html`<section class="${card}">
    <h2>${heading}</h2>
    <form
      id="link-form"
      class="${linkForm}"
      method="post"
      action="${page}/save"
      novalidate
    >
      <input type="hidden" name="intent" value="${editing ? 'update' : 'create'}" />
      <label for="key">Key</label>
      <input
        id="key"
        name="key"
        value="${draft.key}"
        ${editing ? 'readonly' : ''}
        placeholder="leave blank to generate"
      />
      <label for="mode">Type</label>
      <select id="mode" name="mode">
        <option value="single" ${draft.mode === 'single' ? 'selected' : ''}>
          Single destination
        </option>
        <option value="rules" ${draft.mode === 'rules' ? 'selected' : ''}>IP rules with default</option>
      </select>

      <section data-modes="single">
        <h2>Destination</h2>
        <p class="${muted}">
          Disabling this link makes it return 404. A/B splits are created on the Shorten URL page.
        </p>
        <div class="${columnHead}">
          <span class="${grow}">Destination URL</span>
        </div>
        ${variantRowItems}
      </section>

      <section data-modes="rules">
        <h2>IP rules</h2>
        <p class="${muted}">
          Checked top to bottom. The first enabled range that matches goes to its destination.
          Disabling the whole link returns 404.
        </p>
        <div class="${columnHead}">
          <span class="${grow}">IP address or range</span>
          <span class="${grow}">Destination URL</span>
          <span class="${switchHead}"></span>
        </div>
        ${ruleRowItems}
        <div class="${buttons}">
          <button type="submit" class="${secondary}" formaction="${page}/row" name="add" value="rule">
            + Add IP rule
          </button>
        </div>
        <label for="ip_fallback">Everyone else</label>
        <p class="${muted}">
          Used when no enabled rule matches, and for every visitor while the IP routing switch is
          off.
        </p>
        <input id="ip_fallback" class="${grow}" name="ip_fallback" type="url" value="${draft.fallback}" />
      </section>
      <div class="${buttons}"><button type="submit">Save link</button></div>
    </form>
  </section>`
}
