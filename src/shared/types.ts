export interface WorkerSettings {
  no_ref: string
  cors: string
  unique_link: boolean
  custom_link: boolean
  safe_browsing_api_key: string
  max_custom_slug_length: number
  min_random_key_length: number
  random_chars: string
  reserved_slugs: string[]
}

export interface FrontendSettings {
  url: string
  pagesBase: string
  workerOrigin: string
  homePath: string
  shortenPath?: string
  displayDomain: string | null
  theme: string
}

export interface RuntimeConfig {
  frontend: FrontendSettings
  worker: WorkerSettings
  storage: { binding_name: string }
  flagship: { binding_name: string; app_id: string }
}

export type ConfigOverrides = {
  frontend?: Partial<FrontendSettings>
  worker?: Partial<WorkerSettings>
  storage?: Partial<RuntimeConfig['storage']>
  flagship?: Partial<RuntimeConfig['flagship']>
}

export interface Endpoints {
  shortenPage: string | null
  frontendOrigin: string | null
  notFoundPage: string | null
  errorPage: string | null
  safeBrowsingWarning: string | null
  noRefPage: string | null
  safeBrowsing: string
}

export interface WorkerEnv {
  LINKS?: KVNamespace
  TOKENS?: KVNamespace
  ASSETS?: Fetcher
  FLAGS?: FlagshipBinding
  PATTERN_SECRET?: string
  SPECIAL_REDIRECT_RULES?: string
  SAFE_BROWSING_API_KEY?: string
  FLAGSHIP_APP_ID?: string
  FLAGSHIP_API_TOKEN?: string
  FLAGSHIP_API_BASE_URL?: string
  CLOUDFLARE_ACCOUNT_ID?: string
  FRONTEND_URL?: string
  FRONTEND_PAGES_BASE?: string
  FRONTEND_HOME_PATH?: string
  SHORTEN_API_PATH?: string
  WORKER_ORIGIN?: string
  WORKER_CORS?: string
  WORKER_NO_REF?: string
}

export interface FlagshipDetails {
  value?: Record<string, unknown> | null
  variant?: unknown
  reason?: unknown
  errorCode?: unknown
  flagKey?: unknown
  version?: unknown
}

export interface FlagshipBinding {
  getObjectDetails(
    key: string,
    defaultValue: object,
    context?: Record<string, string>,
  ): Promise<FlagshipDetails>
}
