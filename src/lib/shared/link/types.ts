export interface LinkVariant {
  url: string
  weight: number
  enabled: boolean
}

export interface LinkRule {
  cidr: string
  url: string
  enabled: boolean
}

export interface SingleLink {
  type: 'single'
  url: string
  enabled: boolean
}

export interface SplitLink {
  type: 'split'
  variants: LinkVariant[]
  enabled: boolean
  fallback: string | null
}

export interface RulesLink {
  type: 'rules'
  rules: LinkRule[]
  fallback: string
  enabled: boolean
}

export type ParsedLink = SingleLink | SplitLink | RulesLink

export type Validation<T extends object> =
  | ({ ok: true } & T)
  | { ok: false; errors: string[] }

export interface LinkJson {
  kind?: unknown
  enabled?: unknown
  fallback?: unknown
  url?: unknown
  variants?: unknown
  rules?: unknown
}

export interface RowInput {
  [field: string]: unknown
}
