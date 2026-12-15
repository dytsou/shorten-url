import { spawnSync } from 'node:child_process'
import { existsSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { parseSpecialRedirectRules } from '../src/lib/features/special-redirect/service/rules.ts'

const REQUIRED_KEYS = [
  'PATTERN_SECRET',
  'SPECIAL_REDIRECT_RULES',
  'FLAGSHIP_APP_ID',
  'CLOUDFLARE_ACCOUNT_ID',
] as const
const OPTIONAL_KEYS = [
  'FLAGSHIP_API_TOKEN',
  'FRONTEND_HOME_PATH',
  'FRONTEND_URL',
  'FRONTEND_PAGES_BASE',
  'SHORTEN_API_PATH',
] as const

const envFile = resolve('.env')
if (existsSync(envFile)) process.loadEnvFile(envFile)

function secretsPayload(): Record<string, string> {
  const payload: Record<string, string> = {}
  for (const key of REQUIRED_KEYS) {
    const value = process.env[key]
    if (!value) throw new Error(`${key} is required in .env for a local deploy`)
    payload[key] = value
  }
  for (const key of OPTIONAL_KEYS) {
    const value = process.env[key]
    if (value) payload[key] = value
  }
  parseSpecialRedirectRules(payload.SPECIAL_REDIRECT_RULES)
  payload.SPECIAL_REDIRECT_RULES = JSON.stringify(
    JSON.parse(payload.SPECIAL_REDIRECT_RULES as string),
  )
  return payload
}

function main(): void {
  const dryRun = process.argv
    .slice(2)
    .filter((arg) => arg !== '--')
    .includes('--dry-run')
  const dir = mkdtempSync(join(tmpdir(), 'shorten-url-deploy-'))
  const file = join(dir, 'secrets.json')
  try {
    writeFileSync(file, JSON.stringify(secretsPayload()), { mode: 0o600 })
    const command = process.platform === 'win32' ? 'pnpm.cmd' : 'pnpm'
    const args = [
      'exec',
      'cf',
      'deploy',
      '--secrets-file',
      file,
      ...(dryRun ? ['--dry-run'] : []),
    ]
    const result = spawnSync(command, args, {
      stdio: 'inherit',
      env: process.env,
    })
    if (result.error)
      throw new Error(`Could not start cf deploy: ${result.error.message}`)
    process.exitCode = result.status ?? 1
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
}

try {
  main()
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error))
  process.exitCode = 1
}
