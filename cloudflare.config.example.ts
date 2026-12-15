import { bindings, defineConfig } from "cf/config";
import * as entrypoint from "./src/worker.js" with { type: "cf-worker" };

const flagshipAppId = process.env.FLAGSHIP_APP_ID;
const flagship = flagshipAppId
  ? {
      FLAGS: bindings.flagship({ id: flagshipAppId }),
      FLAGSHIP_APP_ID: bindings.text(flagshipAppId),
      CLOUDFLARE_ACCOUNT_ID: bindings.text(process.env.CLOUDFLARE_ACCOUNT_ID ?? ""),
    }
  : {};

export default defineConfig({
  worker: {
    name: "shorten-url",
    compatibilityDate: "2026-09-27",
    entrypoint,
    workersDev: false,
    previewUrls: false,
    assets: {
      runWorkerFirst: true,
      notFoundHandling: "none",
    },
    observability: {
      enabled: true,
      headSamplingRate: 1,
      logs: { enabled: true, invocationLogs: true, persist: true, headSamplingRate: 1 },
      traces: { enabled: true, persist: true, headSamplingRate: 1 },
    },
    env: {
      ASSETS: bindings.assets(),
      LINKS: bindings.kv({ id: "your-kv-namespace-id" }),
      TOKENS: bindings.kv({ id: "your-tokens-kv-namespace-id" }),
      PATTERN_SECRET: bindings.secret(),
      SPECIAL_REDIRECT_RULES: bindings.text(process.env.SPECIAL_REDIRECT_RULES ?? ""),
      ...flagship,
      ...(process.env.FLAGSHIP_API_TOKEN ? { FLAGSHIP_API_TOKEN: bindings.secret() } : {}),
    },
  },
});
