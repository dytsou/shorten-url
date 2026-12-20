export interface FrontendConfig {
  workerOrigin: string
  workerOriginConfigured: boolean
  homePath: string
  shortenApiPath: string
}

export interface SplitDestinationInput {
  url: string
  weight: string
  enabled: boolean
}

export interface IpRuleInput {
  cidr: string
  url: string
  enabled: boolean
}

export type AdvancedInput =
  | {
      mode: 'ab'
      destinations: SplitDestinationInput[]
      fallback: string
    }
  | {
      mode: 'ip'
      rules: IpRuleInput[]
      fallback: string
    }

export interface ShortenInput {
  url: string
  customSlug?: string | null
  advanced?: AdvancedInput | null
}

export interface MetaElementLike {
  getAttribute(name: string): string | null
}

export interface DocumentRefLike {
  querySelector(selector: string): MetaElementLike | null
}

export interface WindowRefLike {
  location?: { origin?: string; pathname?: string }
}

export interface FetchResponseLike {
  ok: boolean
  status: number
  text?: () => Promise<string>
  json?: () => Promise<unknown>
}

export type FetchLike = (
  url: string,
  init: RequestInit,
) => Promise<FetchResponseLike>

export interface WorkerErrorBody {
  message?: unknown
  error?: unknown
}
