import type { FlagDefinition } from '../feature-toggle/index.ts'
import type { FlagDecision } from './decision.ts'

export interface EvaluateOptions {
  targetingKey?: unknown
  context?: Record<string, unknown>
  flagKey?: string
}

export interface FlagshipAdapterOptions {
  fetchImpl?: typeof fetch
  now?: () => number
  evaluationTimeoutMs?: number
}

export interface FlagshipAdapter {
  evaluate(country: unknown, options?: EvaluateOptions): Promise<FlagDecision>
  listFlags(): Promise<unknown>
  getFlag(key?: string): Promise<unknown>
  saveFlag(
    definition: unknown,
    options?: { key?: string; expectedUpdatedAt?: string },
  ): Promise<unknown>
  createFlag(definition: unknown): Promise<unknown>
  publishFlag(definition: unknown, expectedUpdatedAt: string): Promise<unknown>
  upsertProviderFlag(key: string, body: unknown): Promise<unknown>
  normalizeProviderFlag: (flag: unknown) => FlagDefinition | null
}
