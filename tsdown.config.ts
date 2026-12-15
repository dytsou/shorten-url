import { defineConfig } from 'tsdown'

export default defineConfig({
  entry: {
    worker: './src/worker.ts',
    'worker-handler': './src/lib/app/index.ts',
  },
  format: 'esm',
  platform: 'neutral',
  dts: true,
  clean: true,
  deps: {
    neverBundle: ['cloudflare:workers'],
  },
})
