import { describe, expect, it } from 'vitest'
import {
  encodeRulesValue,
  encodeSplitValue,
} from '../src/lib/features/links/domain/index.ts'
import { handleLinksPage } from '../src/lib/features/links/handler/index.ts'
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
  it('locks the fields of a turned-off destination and keeps the others editable', async () => {
    const html = await editPage(
      'campaign',
      encodeSplitValue(
        [
          { url: 'https://a.example/', weight: 50, enabled: true },
          { url: 'https://b.example/', weight: 30, enabled: false },
        ],
        true,
        'https://c.example/',
      ),
    )
    expect(html).toMatch(/value="https:\/\/b\.example\/"\s+readonly/)
    expect(html).not.toMatch(/value="https:\/\/a\.example\/"\s+readonly/)
    expect(html.match(/name="variant_on"/g)).toHaveLength(2)
    expect(html).toContain('aria-label="Destination 2 on"')
  })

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

  it('shows the fallback with an always-on switch that cannot be turned off', async () => {
    const html = await editPage(
      'campaign',
      encodeSplitValue(
        [{ url: 'https://a.example/', weight: 50, enabled: true }],
        true,
        'https://c.example/',
      ),
    )
    expect(html).toMatch(
      /<input\s+type="checkbox"\s+checked\s+disabled\s+aria-label="Fallback always on"/,
    )
  })
})
