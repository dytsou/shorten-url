import { html } from 'hono/html'
import type { Draft } from '../domain/draft.ts'
import {
  card,
  columnHead,
  columns,
  grow,
  linkForm,
  readonlyWeight,
  switchHead,
  weightCol,
} from './styles/form.ts'
import { buttons, muted, secondary } from './styles/status.ts'
import { switchToggle } from './styles/switch.ts'
import type { Html } from './styles/types.ts'

export interface FormSectionInput {
  page: string
  draft: Draft
  editing: boolean
  variantRowItems: Html[]
  ruleRowItems: Html[]
  remaining: number
}

export function linkFormSection({
  page,
  draft,
  editing,
  variantRowItems,
  ruleRowItems,
  remaining,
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
        <option value="ab" ${draft.mode === 'ab' ? 'selected' : ''}>A/B split by weight</option>
        <option value="rules" ${draft.mode === 'rules' ? 'selected' : ''}>IP rules with default</option>
      </select>

      <section data-modes="single ab">
        <h2 data-modes="single">Destination</h2>
        <h2 data-modes="ab">Destinations</h2>
        <p class="${muted}" data-modes="single">Disabling this link makes it return 404.</p>
        <p class="${muted}" data-modes="ab">
          Weights are percentages of visitors. The fallback takes whatever the enabled
          destinations do not. Turning a destination off gives its share to the fallback.
          Switching the A/B test off on the Routing switches page sends every A/B link to its
          fallback. Disabling the whole link returns 404.
        </p>
        <div class="${columnHead}">
          <span class="${grow}">Destination URL</span>
          <span class="${weightCol}" data-modes="ab">Weight (%)</span>
          <span class="${switchHead}" data-modes="ab"></span>
        </div>
        ${variantRowItems}
        <div class="${buttons}" data-modes="ab">
          <button
            type="submit"
            class="${secondary}"
            formaction="${page}/row"
            name="add"
            value="variant"
          >
            + Add destination
          </button>
        </div>
        <div data-modes="ab">
          <label for="fallback">Fallback</label>
          <div class="${columns}">
            <input
              id="fallback"
              class="${grow}"
              name="fallback"
              type="url"
              placeholder="https://example.com/fallback"
              value="${draft.fallback}"
            />
            <span class="${readonlyWeight}" title="Set by the other destinations; not editable"
              ><output id="fallback-weight">${remaining}</output>%</span
            >
            <span class="${switchToggle}" title="The fallback is always on">
              <input type="checkbox" checked disabled aria-label="Fallback always on" />
              <span></span>
            </span>
          </div>
        </div>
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
