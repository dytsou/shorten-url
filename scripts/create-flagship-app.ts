import { spawnSync } from 'node:child_process'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'

const DEFAULT_NAME = 'shorten-url'
const NAME_PATTERN = /^[A-Za-z0-9_-]{1,64}$/
const KEY = 'FLAGSHIP_APP_ID'

interface CliOptions {
  name: string
  envFile: string
  dryRun: boolean
}

interface FlagshipApp {
  id: string
  name?: string
}

function parseArgs(argv: string[]): CliOptions {
  const options: CliOptions = {
    name: DEFAULT_NAME,
    envFile: '.env',
    dryRun: false,
  }
  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index]
    if (arg === '--') continue
    if (arg === '--dry-run') options.dryRun = true
    else if (arg === '--name') {
      index += 1
      options.name = argv[index] ?? ''
    } else if (arg === '--env-file') {
      index += 1
      options.envFile = argv[index] ?? ''
    } else throw new Error(`Unknown argument: ${arg}`)
  }
  if (!NAME_PATTERN.test(options.name)) {
    throw new Error(
      '--name must be 1-64 letters, numbers, hyphens, or underscores',
    )
  }
  if (!options.envFile) throw new Error('--env-file needs a path')
  return options
}

function runCf(args: string[]): string {
  const command = process.platform === 'win32' ? 'pnpm.cmd' : 'pnpm'
  const result = spawnSync(command, ['exec', 'cf', ...args], {
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'inherit'],
  })
  if (result.error)
    throw new Error(`Could not start cf: ${result.error.message}`)
  if (result.status !== 0)
    throw new Error(`cf ${args.join(' ')} exited with ${result.status}`)
  return result.stdout
}

function readEnvLines(path: string): string[] {
  if (!existsSync(path)) return []
  const lines = readFileSync(path, 'utf8').split('\n')
  if (lines.at(-1) === '') lines.pop()
  return lines
}

function recordedAppId(lines: string[]): string {
  const line = lines.find((existing) => existing.startsWith(`${KEY}=`))
  return line ? line.slice(KEY.length + 1).trim() : ''
}

function appById(id: string): FlagshipApp | null {
  try {
    const app = JSON.parse(
      runCf(['flagship', 'apps', 'get', id]),
    ) as FlagshipApp | null
    return app?.id === id ? app : null
  } catch {
    return null
  }
}

function appByName(name: string): FlagshipApp | null {
  const apps: unknown = JSON.parse(runCf(['flagship', 'apps', 'list']))
  if (!Array.isArray(apps))
    throw new Error('Unexpected output from cf flagship apps list')
  return (apps as FlagshipApp[]).find((app) => app?.name === name) ?? null
}

// The list can lag behind a fresh create, so check the recorded ID first.
function findExistingApp(name: string, lines: string[]): FlagshipApp | null {
  const recorded = recordedAppId(lines)
  const byId = recorded ? appById(recorded) : null
  if (byId?.name === name) return byId
  return appByName(name)
}

function createApp(name: string): string {
  const app = JSON.parse(
    runCf(['flagship', 'apps', 'create', '--name', name]),
  ) as FlagshipApp
  if (typeof app?.id !== 'string' || !app.id) {
    throw new Error('cf flagship apps create returned no id')
  }
  return app.id
}

function setEnvValue(path: string, lines: string[], value: string): void {
  const line = `${KEY}=${value}`
  let replaced = false
  const next = lines.map((existing) => {
    if (!existing.startsWith(`${KEY}=`)) return existing
    replaced = true
    return line
  })
  if (!replaced) next.push(line)
  writeFileSync(path, `${next.join('\n')}\n`)
}

function main(): void {
  const options = parseArgs(process.argv.slice(2))
  const envPath = resolve(options.envFile)
  const lines = readEnvLines(envPath)
  const existing = findExistingApp(options.name, lines)

  if (options.dryRun) {
    console.error(
      existing
        ? `Flagship app "${options.name}" already exists: ${existing.id}`
        : `Would create Flagship app "${options.name}".`,
    )
    return
  }

  const id = existing ? existing.id : createApp(options.name)
  console.error(
    existing
      ? `Reusing existing Flagship app "${options.name}".`
      : `Created Flagship app "${options.name}".`,
  )
  setEnvValue(envPath, lines, id)
  console.error(`Wrote ${KEY} to ${options.envFile}.`)
  console.log(id)
}

try {
  main()
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error))
  process.exit(1)
}
