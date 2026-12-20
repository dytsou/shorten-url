import { parseLinkValue } from '../../../src/shared/link/link-value.ts'
import { fallbackWeight } from '../../../src/shared/link/weights.ts'

export type DestinationLine =
  | { kind: 'url'; url: string }
  | { kind: 'variant'; url: string; weight: number; enabled: boolean }
  | { kind: 'fallback'; url: string | null; rest: string }
  | { kind: 'rule'; cidr: string; url: string; enabled: boolean }
  | { kind: 'default'; url: string }

export interface LinkView {
  enabled: boolean
  // Shown above the destinations, and only for links that are not single.
  tag: string | null
  lines: DestinationLine[]
}

// The stored value as the table shows it. The server sends the raw value;
// the shape of it is decided here, from the same parser the Worker uses.
export function describeLink(value: string): LinkView {
  const link = parseLinkValue(value)
  if (link.type === 'single') {
    return {
      enabled: link.enabled,
      tag: null,
      lines: [{ kind: 'url', url: link.url }],
    }
  }
  if (link.type === 'split') {
    const rest = fallbackWeight(link.variants)
    return {
      enabled: link.enabled,
      tag: 'A/B split',
      lines: [
        ...link.variants.map(
          (variant): DestinationLine => ({
            kind: 'variant',
            url: variant.url,
            weight: variant.weight,
            enabled: variant.enabled,
          }),
        ),
        {
          kind: 'fallback',
          url: link.fallback,
          rest: rest > 0 ? `${rest}% rest` : 'unused',
        },
      ],
    }
  }
  return {
    enabled: link.enabled,
    tag: 'IP rules',
    lines: [
      ...link.rules.map(
        (rule): DestinationLine => ({
          kind: 'rule',
          cidr: rule.cidr,
          url: rule.url,
          enabled: rule.enabled,
        }),
      ),
      { kind: 'default', url: link.fallback },
    ],
  }
}
