import type {
  LinkJson,
  LinkRule,
  LinkVariant,
  ParsedLink,
  RulesLink,
  SingleLink,
  SplitLink,
} from './types.ts'

export function singleLink(url: string, enabled = true): SingleLink {
  return { type: 'single', url, enabled }
}

export function splitLink(
  variants: LinkVariant[],
  enabled = true,
  fallback: string | null = null,
): SplitLink {
  return { type: 'split', variants, enabled, fallback }
}

export function rulesLink(
  rules: LinkRule[],
  fallback: string,
  enabled = true,
): RulesLink {
  return { type: 'rules', rules, fallback, enabled }
}

export function normalizeVariant(variant: LinkVariant): LinkVariant {
  return {
    url: variant.url,
    weight: variant.weight,
    enabled: variant.enabled !== false,
  }
}

export function normalizeRule(rule: LinkRule): LinkRule {
  return { cidr: rule.cidr, url: rule.url, enabled: rule.enabled !== false }
}

function linkFromJson(parsed: LinkJson | null): ParsedLink | null {
  const enabled = parsed?.enabled !== false
  const fallback =
    typeof parsed?.fallback === 'string' && parsed.fallback
      ? parsed.fallback
      : null
  if (parsed?.kind === 'single' && typeof parsed.url === 'string') {
    return singleLink(parsed.url, enabled)
  }
  if (parsed?.kind === 'split' && Array.isArray(parsed.variants)) {
    return splitLink(
      (parsed.variants as LinkVariant[]).map(normalizeVariant),
      enabled,
      fallback,
    )
  }
  if (
    parsed?.kind === 'rules' &&
    Array.isArray(parsed.rules) &&
    typeof parsed.fallback === 'string'
  ) {
    return rulesLink(
      (parsed.rules as LinkRule[]).map(normalizeRule),
      parsed.fallback,
      enabled,
    )
  }
  return null
}

export function parseLinkValue(value: string): ParsedLink {
  if (typeof value === 'string' && value.startsWith('{')) {
    try {
      const link = linkFromJson(JSON.parse(value) as LinkJson | null)
      if (link) return link
    } catch {
      return singleLink(value)
    }
  }
  return singleLink(value)
}

export function encodeLinkValue(link: ParsedLink): string {
  if (link.type === 'single') {
    if (link.enabled) return link.url
    return JSON.stringify({ kind: 'single', url: link.url, enabled: false })
  }
  if (link.type === 'split') {
    return JSON.stringify({
      kind: 'split',
      variants: link.variants.map(({ url, weight, enabled }) => ({
        url,
        weight,
        enabled: enabled !== false,
      })),
      enabled: link.enabled,
      fallback: link.fallback,
    })
  }
  return JSON.stringify({
    kind: 'rules',
    rules: link.rules.map(({ cidr, url, enabled }) => ({
      cidr,
      url,
      enabled: enabled !== false,
    })),
    fallback: link.fallback,
    enabled: link.enabled,
  })
}

export function encodeSplitValue(
  variants: LinkVariant[],
  enabled = true,
  fallback: string | null = null,
): string {
  return encodeLinkValue(splitLink(variants, enabled, fallback))
}

export function encodeRulesValue(
  rules: LinkRule[],
  fallback: string,
  enabled = true,
): string {
  return encodeLinkValue(rulesLink(rules, fallback, enabled))
}

export function setLinkEnabled(value: string, enabled: boolean): string {
  return encodeLinkValue({ ...parseLinkValue(value), enabled } as ParsedLink)
}
