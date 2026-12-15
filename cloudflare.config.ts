import { bindings, defineConfig } from 'cf/config'
import * as entrypoint from './src/worker.ts' with { type: 'cf-worker' }

const flagshipAppId = '4df64ba2-f9b9-4ff5-804c-e5e805ddea51'

const config: ReturnType<typeof defineConfig> = defineConfig({
  worker: {
    name: 'shorten-url',
    compatibilityDate: '2026-09-27',
    entrypoint,
    workersDev: false,
    previewUrls: false,
    assets: {
      runWorkerFirst: true,
      notFoundHandling: 'none',
    },
    observability: {
      enabled: true,
      headSamplingRate: 1,
      logs: {
        enabled: true,
        invocationLogs: true,
        persist: true,
        headSamplingRate: 1,
      },
      traces: { enabled: true, persist: true, headSamplingRate: 1 },
    },
    env: {
      ASSETS: bindings.assets(),
      LINKS: bindings.kv({ id: '863652ccd8aa41ba9a0f939ec5c341f7' }),
      TOKENS: bindings.kv({ id: 'ff26699ab9a1482a845b75640aea6228' }),
      FLAGS: bindings.flagship({ id: flagshipAppId }),
      PATTERN_SECRET: bindings.secret(),
      FLAGSHIP_APP_ID: bindings.secret(),
      CLOUDFLARE_ACCOUNT_ID: bindings.secret(),
      SPECIAL_REDIRECT_RULES: bindings.secret(),
      FRONTEND_HOME_PATH: bindings.secret(),
      FRONTEND_URL: bindings.secret(),
      FRONTEND_PAGES_BASE: bindings.secret(),
      SHORTEN_API_PATH: bindings.secret(),
      FLAGSHIP_API_TOKEN: bindings.secret(),
    },
  },
})

export default config
