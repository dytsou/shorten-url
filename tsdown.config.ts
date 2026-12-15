import { defineConfig } from 'tsdown'

export default defineConfig({
  entry: {
    worker: './src/worker.ts',
    'worker-handler': './src/lib/worker-handler/index.ts',
  },
  format: 'esm',
  platform: 'neutral',
  dts: true,
  clean: true,
  deps: {
    neverBundle: ['cloudflare:workers'],
  },
})
