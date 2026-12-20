import { describe, expect, it } from 'vitest'
import { handleLinksPage } from '../src/lib/features/links/handler/index.ts'
import { encodeRulesValue } from '../src/lib/shared/link/index.ts'
import { createRuntimeConfig } from '../src/lib/shared/runtime-config.ts'
import type { WorkerEnv } from '../src/lib/shared/types.ts'
import { createLinksKv } from './mocks/links-kv.ts'
import { createAuthEnv, mintToken } from './mocks/pattern-tokens.ts'

const ORIGIN = 'https://short.example'
const worker = createRuntimeConfig({}).worker

async function editPage(key: string, value: string): Promise<string> {
  const env: WorkerEnv = {
    ...createAuthEnv(),
    LINKS: createLinksKv({ [key]: value }) as unknown as KVNamespace,
  }
  const token = await mintToken(env, 'member')
  const response = await handleLinksPage(
    new Request(`${ORIGIN}/shorten/links?edit=${key}`, {
      headers: { cookie: `shorten_url_pat=${token}` },
    }),
    env,
    { homePath: '/shorten', worker },
  )
  return response.text()
}

describe('destination and IP rule switches', () => {
  it('locks a turned-off IP rule and renders each rule with a switch', async () => {
    const html = await editPage(
      'vip',
      encodeRulesValue(
        [
          {
            cidr: '203.0.113.0/24',
            url: 'https://vip.example/',
            enabled: false,
          },
          {
            cidr: '198.51.100.0/24',
            url: 'https://team.example/',
            enabled: true,
          },
        ],
        'https://default.example/',
      ),
    )
    expect(html).toMatch(/value="203\.0\.113\.0\/24"\s+readonly/)
    expect(html).not.toMatch(/value="198\.51\.100\.0\/24"\s+readonly/)
    expect(html.match(/name="rule_on"/g)).toHaveLength(2)
  })
})
