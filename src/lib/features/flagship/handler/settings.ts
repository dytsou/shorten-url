import type { AuthResult } from '../../../middleware/auth.ts'
import { log, logError } from '../../../shared/observability.ts'
import type { Responses } from '../../../shared/responses.ts'
import {
  type FlagDefinition,
  fromProviderFlag,
  SHORTENING_FLAG_KEY,
  validateFlagDefinition,
} from '../domain/index.ts'
import {
  type FlagshipAdapter,
  FlagshipManagementError,
} from '../service/index.ts'

const MAX_BODY_BYTES = 100 * 1024

export interface PublicFlag extends FlagDefinition {
  updatedAt: string | null
}

export interface FlagManagement {
  handle(request: Request, route: string): Promise<Response>
}

const CURRENT_VERSION_REQUIRED = 'A current version is required'

function json(response: Responses, payload: unknown, status = 200): Response {
  const result = response.jsonResponse(payload, status)
  result.headers.set('cache-control', 'no-store')
  return result
}

function jsonError(
  responses: Responses,
  status: number,
  message: string,
): Response {
  return json(responses, { status, message }, status)
}

function invalidDefinition(responses: Responses, errors: string[]): Response {
  return jsonError(responses, 400, errors.join('; '))
}

function expectedVersion(value: unknown): string | null {
  return typeof value === 'string' && value ? value : null
}

function payloadTooLarge(): FlagshipManagementError {
  return new FlagshipManagementError('Payload too large', 413)
}

function publicFlag(flag: unknown): PublicFlag | null {
  const normalized = fromProviderFlag(flag)
  if (!normalized) return null
  const updatedAt = (flag as { updated_at?: unknown }).updated_at
  return {
    ...normalized,
    updatedAt: typeof updatedAt === 'string' ? updatedAt : null,
  }
}

async function readJson(request: Request): Promise<unknown> {
  const length = Number(request.headers.get('content-length') || 0)
  if (length > MAX_BODY_BYTES) throw payloadTooLarge()
  const text = await request.text()
  if (new TextEncoder().encode(text).byteLength > MAX_BODY_BYTES) {
    throw payloadTooLarge()
  }
  try {
    return JSON.parse(text)
  } catch {
    throw new FlagshipManagementError('Invalid JSON format', 400)
  }
}

function safeError(error: unknown): { status: number; message: string } {
  if (error instanceof FlagshipManagementError) {
    return {
      status: error.status,
      message: error.status === 400 ? error.message : 'Flagship request failed',
    }
  }
  return { status: 502, message: 'Flagship request failed' }
}

export function createFlagManagement({
  adapter,
  responses,
  authorize,
}: {
  adapter: FlagshipAdapter
  responses: Responses
  authorize: (request: Request) => Promise<AuthResult>
}): FlagManagement {
  async function handleFlags(): Promise<Response> {
    const flags = await adapter.listFlags()
    const result = (Array.isArray(flags) ? flags : [flags])
      .map(publicFlag)
      .filter((flag): flag is PublicFlag => flag !== null)
      .filter((flag) => flag.key === SHORTENING_FLAG_KEY)
    return json(responses, { flags: result })
  }

  async function handleCreateFlag(request: Request): Promise<Response> {
    const validated = validateFlagDefinition(await readJson(request))
    if (!validated.ok) return invalidDefinition(responses, validated.errors)
    const result = await adapter.createFlag(validated.value)
    return json(responses, { flag: publicFlag(result) }, 201)
  }

  async function handleSaveFlag(request: Request): Promise<Response> {
    const { expectedUpdatedAt, ...definition } = (await readJson(request)) as {
      expectedUpdatedAt?: unknown
      [field: string]: unknown
    }
    const version = expectedVersion(expectedUpdatedAt)
    if (!version) return jsonError(responses, 409, CURRENT_VERSION_REQUIRED)
    const validated = validateFlagDefinition(definition)
    if (!validated.ok) return invalidDefinition(responses, validated.errors)
    const result = await adapter.saveFlag(validated.value, {
      expectedUpdatedAt: version,
    })
    return json(responses, { flag: publicFlag(result) })
  }

  async function handlePublishFlag(request: Request): Promise<Response> {
    const { expectedUpdatedAt } = (await readJson(request)) as {
      expectedUpdatedAt?: unknown
    }
    const version = expectedVersion(expectedUpdatedAt)
    if (!version) return jsonError(responses, 409, CURRENT_VERSION_REQUIRED)
    const current = await adapter.getFlag(SHORTENING_FLAG_KEY)
    const definition = fromProviderFlag(current)
    if (!definition)
      throw new FlagshipManagementError('Invalid Flagship definition', 502)
    const result = await adapter.publishFlag(definition, version)
    return json(responses, { flag: publicFlag(result) })
  }

  async function dispatch(request: Request, route: string): Promise<Response> {
    if (route === 'flags' && request.method === 'GET') return handleFlags()
    if (route === 'flag' && request.method === 'POST')
      return handleCreateFlag(request)
    if (route.startsWith('flag:') && request.method === 'PUT')
      return handleSaveFlag(request)
    if (route.startsWith('publish:') && request.method === 'POST') {
      return handlePublishFlag(request)
    }
    return jsonError(responses, 404, 'Settings route not found')
  }

  async function handle(request: Request, route: string): Promise<Response> {
    const authorization = await authorize(request)
    if (!authorization.ok) {
      log('warn', 'flagship.settings_denied', { reason: authorization.reason })
      return jsonError(responses, authorization.status, authorization.message)
    }

    try {
      return await dispatch(request, route)
    } catch (error) {
      logError('flagship.settings_failed', error, { route })
      const failure = safeError(error)
      return jsonError(responses, failure.status, failure.message)
    }
  }

  return { handle }
}
