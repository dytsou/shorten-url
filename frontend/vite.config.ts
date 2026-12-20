import { readFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import react from '@vitejs/plugin-react'
import { marked } from 'marked'
import { defineConfig, loadEnv, type Plugin } from 'vite'
import config from '../config/config.ts'
import { createRuntimeConfig } from '../src/lib/shared/runtime-config.ts'

const docsDirectory = new URL('../docs/', import.meta.url)

function siteDocsAssets(): Plugin {
  return {
    name: 'site-docs-assets',
    apply: 'build',
    async generateBundle() {
      const [
        docsIndexHtml,
        aboutTemplate,
        aboutMarkdown,
        apiIndexHtml,
        openApiSpec,
      ] = await Promise.all([
        readFile(new URL('index.html', docsDirectory), 'utf8'),
        readFile(new URL('about-template.html', import.meta.url), 'utf8'),
        readFile(new URL('about.md', docsDirectory), 'utf8'),
        readFile(new URL('api/index.html', docsDirectory), 'utf8'),
        readFile(new URL('api/openapi.yaml', docsDirectory), 'utf8'),
      ])

      const projectGuide = aboutMarkdown.replace(
        /^# URL Shortener$/m,
        '## URL Shortener',
      )
      const aboutHtml = aboutTemplate.replace(
        '<!-- ABOUT_CONTENT -->',
        marked.parse(projectGuide, { async: false }),
      )

      this.emitFile({
        type: 'asset',
        fileName: 'docs/index.html',
        source: docsIndexHtml,
      })
      this.emitFile({
        type: 'asset',
        fileName: 'about.html',
        source: aboutHtml,
      })
      this.emitFile({
        type: 'asset',
        fileName: 'api/index.html',
        source: apiIndexHtml,
      })
      this.emitFile({
        type: 'asset',
        fileName: 'api/openapi.yaml',
        source: openApiSpec,
      })
    },
  }
}

export default defineConfig(({ mode }) => {
  const { SHORTEN_API_PATH = '' } = loadEnv(
    mode,
    fileURLToPath(new URL('..', import.meta.url)),
    'SHORTEN_API_PATH',
  )
  const { worker } = createRuntimeConfig({}, config)
  return {
    root: fileURLToPath(new URL('.', import.meta.url)),
    base: '/',
    publicDir: 'static',
    plugins: [react(), siteDocsAssets()],
    define: {
      __SHORTEN_API_PATH__: JSON.stringify(SHORTEN_API_PATH),
      __SLUG_RULES__: JSON.stringify({
        customLink: worker.custom_link,
        maxLength: worker.max_custom_slug_length,
        reservedSlugs: worker.reserved_slugs,
      }),
    },
  }
})
