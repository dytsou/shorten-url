import { trimSlashes } from './paths.ts'
import type {
  ConfigOverrides,
  FrontendSettings,
  RuntimeConfig,
  WorkerEnv,
  WorkerSettings,
} from './types.ts'

const DEFAULT_FRONTEND: FrontendSettings = {
  url: '',
  pagesBase: '',
  workerOrigin: '',
  homePath: '/',
  displayDomain: null,
  theme: '',
}

const DEFAULT_WORKER: WorkerSettings = {
  no_ref: 'off',
  cors: 'on',
  unique_link: true,
  custom_link: true,
  safe_browsing_api_key: '',
  max_custom_slug_length: 50,
  min_random_key_length: 6,
  random_chars: 'ABCDEFGHJKMNPQRSTWXYZabcdefhijkmnprstwxyz2345678',
  reserved_slugs: [
    'api',
    'admin',
    'www',
    'mail',
    'ftp',
    'localhost',
    'password',
    'help',
    'support',
    'contact',
    'about',
    'settings',
  ],
}

const DEFAULT_CONFIG: RuntimeConfig = {
  frontend: DEFAULT_FRONTEND,
  worker: DEFAULT_WORKER,
  storage: { binding_name: 'LINKS' },
  flagship: { binding_name: 'FLAGS', app_id: '' },
}

type PlainObject = Record<string, unknown>

function isPlainObject(value: unknown): value is PlainObject {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function cloneConfig<T>(value: T): T {
  if (Array.isArray(value)) return [...value] as T
  if (isPlainObject(value)) {
    return Object.fromEntries(
      Object.entries(value).map(([key, entry]) => [key, cloneConfig(entry)]),
    ) as T
  }
  return value
}

function mergeConfig<T>(base: T, override: unknown): T {
  const result = cloneConfig(base) as PlainObject
  if (!isPlainObject(override)) return result as T

  for (const [key, value] of Object.entries(override)) {
    result[key] = isPlainObject(value)
      ? mergeConfig(result[key] || {}, value)
      : value
  }
  return result as T
}

function normalizeRoutePath(value: string): string {
  const trimmed = trimSlashes(value.trim())
  return trimmed ? `/${trimmed}` : '/'
}

function envValue(
  env: WorkerEnv,
  name: keyof WorkerEnv,
  fallback: string,
): string {
  const value = env[name]
  return typeof value === 'string' && value ? value : fallback
}

export function createRuntimeConfig(
  env: WorkerEnv = {},
  overrides: ConfigOverrides = {},
): RuntimeConfig {
  const config = mergeConfig<RuntimeConfig>(DEFAULT_CONFIG, overrides)

  config.frontend.url = envValue(env, 'FRONTEND_URL', config.frontend.url)
  config.frontend.pagesBase = envValue(
    env,
    'FRONTEND_PAGES_BASE',
    config.frontend.pagesBase || config.frontend.url,
  )
  config.frontend.workerOrigin = envValue(
    env,
    'WORKER_ORIGIN',
    config.frontend.workerOrigin,
  )
  config.frontend.homePath = envValue(
    env,
    'FRONTEND_HOME_PATH',
    config.frontend.homePath,
  )
  config.frontend.shortenPath = normalizeRoutePath(
    envValue(
      env,
      'SHORTEN_API_PATH',
      config.frontend.shortenPath || config.frontend.homePath,
    ),
  )
  config.worker.cors = envValue(env, 'WORKER_CORS', config.worker.cors)
  config.worker.no_ref = envValue(env, 'WORKER_NO_REF', config.worker.no_ref)
  config.flagship.app_id = envValue(
    env,
    'FLAGSHIP_APP_ID',
    config.flagship.app_id,
  )

  return config
}

export const defaultConfig: RuntimeConfig = DEFAULT_CONFIG
