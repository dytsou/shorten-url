export interface FrontendConfig {
  workerOrigin: string
  workerOriginConfigured: boolean
  homePath: string
  shortenApiPath: string
}

export interface ShortenInput {
  url: string
  customSlug?: string | null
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
