export type Obj = Record<string, unknown>

export interface ConditionInput {
  attribute?: unknown
  operator?: unknown
  value?: unknown
}

export interface NormalizedVariant {
  key: string
  value: { url: string }
}

export interface NormalizedCondition {
  attribute: string
  operator: string
  value: unknown
}

export interface NormalizedRule {
  priority: number
  variant: string
  conditions: NormalizedCondition[]
  rolloutPercentage?: number
}

export interface FlagDefinition {
  key: string
  description: string
  enabled: boolean
  defaultVariant: string
  variants: NormalizedVariant[]
  rules: NormalizedRule[]
}

export interface ValidationFailure {
  ok: false
  errors: string[]
}

export type FlagValidation =
  | { ok: true; errors: []; value: FlagDefinition }
  | ValidationFailure

export interface FlagEvaluation {
  outcome: 'matched' | 'unmatched' | 'unpublished'
  country: string | null
  variant?: string
  destination?: string
  fallbackReason?: string
}
