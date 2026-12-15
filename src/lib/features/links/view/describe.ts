import { html } from 'hono/html'
import { fallbackWeight, parseLinkValue } from '../../../shared/link/index.ts'
import { muted } from './styles/status.ts'
import type { Html } from './styles/types.ts'

export const lineBreak: Html = html`<br />`

export function describeLink(value: string): {
  label: string
  details: unknown[]
  enabled: boolean
} {
  const link = parseLinkValue(value)
  let label: string
  let lines: unknown[]
  if (link.type === 'single') {
    label = 'Single'
    lines = [link.url]
  } else if (link.type === 'split') {
    label = 'A/B split'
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
    label = 'IP rules'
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
    label,
    details: lines.flatMap((line, index) =>
      index ? [lineBreak, line] : [line],
    ),
    enabled: link.enabled,
  }
}
