import { html } from 'hono/html'
import { fallbackWeight, parseLinkValue } from '../../../shared/link/index.ts'
import { muted } from './styles/status.ts'
import type { Html } from './styles/types.ts'

export const lineBreak: Html = html`<br />`

// A tag is shown above the destinations only for links that are not single.
export function describeLink(value: string): {
  tag: string | null
  details: unknown[]
  enabled: boolean
} {
  const link = parseLinkValue(value)
  let tag: string | null = null
  let lines: unknown[]
  if (link.type === 'single') {
    lines = [link.url]
  } else if (link.type === 'split') {
    tag = 'A/B split'
    const rest = fallbackWeight(link.variants)
    lines = link.variants.map((variant) =>
      variant.enabled
        ? html`${variant.url} <span class="${muted}">${variant.weight}%</span>`
        : html`<span class="${muted}">${variant.url} ${variant.weight}% off</span>`,
    )
    const restLabel = rest > 0 ? `${rest}% rest` : 'unused'
    lines.push(
      html`${link.fallback} <span class="${muted}">${restLabel}</span>`,
    )
  } else {
    tag = 'IP rules'
    lines = link.rules.map((rule) =>
      rule.enabled
        ? html`${rule.cidr} → ${rule.url}`
        : html`<span class="${muted}">${rule.cidr} → ${rule.url} off</span>`,
    )
    lines.push(
      html`<span class="${muted}">everyone else →</span> ${link.fallback}`,
    )
  }
  return {
    tag,
    details: lines.flatMap((line, index) =>
      index ? [lineBreak, line] : [line],
    ),
    enabled: link.enabled,
  }
}
