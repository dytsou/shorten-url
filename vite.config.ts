import { cloudflare } from '@cloudflare/vite-plugin'
import { defineConfig } from 'vite'

const config: ReturnType<typeof defineConfig> = defineConfig({
  plugins: [cloudflare()],
  publicDir: 'frontend/dist',
})

export default config
