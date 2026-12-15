import { HASH_KEY } from '../../../shared/link/constants.ts'
import { parseLinkValue } from '../../../shared/link/index.ts'
import type { WorkerSettings } from '../../../shared/types.ts'

export type VariantDraft = { url: string; weight: string; enabled: boolean }

export type RuleDraft = { cidr: string; url: string; enabled: boolean }

export type Draft = {
  mode: string
  key: string
  variants: VariantDraft[]
  rules: RuleDraft[]
  fallback: string
}

export function blankDraft(): Draft {
  return {
    mode: 'ab',
    key: '',
    variants: [{ url: '', weight: '50', enabled: true }],
    rules: [{ cidr: '', url: '', enabled: true }],
    fallback: '',
  }
}

export function draftFromLink(key: string, value: string): Draft {
  const link = parseLinkValue(value)
  const draft = blankDraft()
  draft.key = key
  if (link.type === 'single') {
    draft.mode = 'single'
    draft.variants = [{ url: link.url, weight: '100', enabled: true }]
  } else if (link.type === 'split') {
    draft.mode = 'ab'
    draft.variants = link.variants.map((variant) => ({
      url: variant.url,
      weight: String(variant.weight),
      enabled: variant.enabled,
    }))
  } else {
    draft.mode = 'rules'
    draft.rules = link.rules.length
      ? link.rules.map((rule) => ({
          cidr: rule.cidr,
          url: rule.url,
          enabled: rule.enabled,
        }))
      : [{ cidr: '', url: '', enabled: true }]
  }
  if (link.type !== 'single') draft.fallback = link.fallback ?? ''
  return draft
}

export function readDraft(form: FormData): Draft {
  const urls = form.getAll('url').map((value) => String(value).trim())
  const weights = form.getAll('weight').map((value) => String(value).trim())
  const cidrs = form.getAll('cidr').map((value) => String(value).trim())
  const ruleUrls = form.getAll('rule_url').map((value) => String(value).trim())
  const variantOn = new Set(form.getAll('variant_on').map(String))
  const ruleOn = new Set(form.getAll('rule_on').map(String))
  const variantCount = Math.max(urls.length, weights.length, 1)
  const ruleCount = Math.max(cidrs.length, ruleUrls.length, 1)
  return {
    mode: String(form.get('mode') ?? 'ab'),
    key: String(form.get('key') ?? '').trim(),
    variants: Array.from({ length: variantCount }, (_, index) => ({
      url: urls[index] ?? '',
      weight: weights[index] ?? '',
      enabled: variantOn.has(String(index)),
    })),
    rules: Array.from({ length: ruleCount }, (_, index) => ({
      cidr: cidrs[index] ?? '',
      url: ruleUrls[index] ?? '',
      enabled: ruleOn.has(String(index)),
    })),
    fallback: String(
      form.get(
        String(form.get('mode')) === 'rules' ? 'ip_fallback' : 'fallback',
      ) ?? '',
    ).trim(),
  }
}

export function isShortLinkKey(
  name: string,
  worker: Pick<WorkerSettings, 'max_custom_slug_length'>,
): boolean {
  return name.length <= worker.max_custom_slug_length && !HASH_KEY.test(name)
}
