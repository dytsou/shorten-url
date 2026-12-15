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

function json(response: Responses, payload: unknown, status = 200): Response {
  const result = response.jsonResponse(payload, status)
  result.headers.set('cache-control', 'no-store')
  return result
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
  if (length > MAX_BODY_BYTES)
    throw new FlagshipManagementError('Payload too large', 413)
  const text = await request.text()
  if (new TextEncoder().encode(text).byteLength > MAX_BODY_BYTES) {
    throw new FlagshipManagementError('Payload too large', 413)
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
    const body = await readJson(request)
    const validated = validateFlagDefinition(body)
    if (!validated.ok) {
      return json(
        responses,
        { status: 400, message: validated.errors.join('; ') },
        400,
      )
    }
    const result = await adapter.createFlag(validated.value)
    return json(responses, { flag: publicFlag(result) }, 201)
  }

  async function handleSaveFlag(request: Request): Promise<Response> {
    const { expectedUpdatedAt, ...definition } = (await readJson(request)) as {
      expectedUpdatedAt?: unknown
      [field: string]: unknown
    }
    if (typeof expectedUpdatedAt !== 'string' || !expectedUpdatedAt) {
      return json(
        responses,
        { status: 409, message: 'A current version is required' },
        409,
      )
    }
    const validated = validateFlagDefinition(definition)
    if (!validated.ok) {
      return json(
        responses,
        { status: 400, message: validated.errors.join('; ') },
        400,
      )
    }
    const result = await adapter.saveFlag(validated.value, {
      expectedUpdatedAt,
    })
    return json(responses, { flag: publicFlag(result) })
  }

  async function handlePublishFlag(request: Request): Promise<Response> {
    const { expectedUpdatedAt } = (await readJson(request)) as {
      expectedUpdatedAt?: unknown
    }
    if (typeof expectedUpdatedAt !== 'string' || !expectedUpdatedAt) {
      return json(
        responses,
        { status: 409, message: 'A current version is required' },
        409,
      )
    }
    const current = await adapter.getFlag(SHORTENING_FLAG_KEY)
    const definition = fromProviderFlag(current)
    if (!definition)
      throw new FlagshipManagementError('Invalid Flagship definition', 502)
    const result = await adapter.publishFlag(definition, expectedUpdatedAt)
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
    return json(
      responses,
      { status: 404, message: 'Settings route not found' },
      404,
    )
  }

  async function handle(request: Request, route: string): Promise<Response> {
    const authorization = await authorize(request)
    if (!authorization.ok) {
      log('warn', 'flagship.settings_denied', { reason: authorization.reason })
      return json(
        responses,
        { status: authorization.status, message: authorization.message },
        authorization.status,
      )
    }

    try {
      return await dispatch(request, route)
    } catch (error) {
      logError('flagship.settings_failed', error, { route })
      const failure = safeError(error)
      return json(
        responses,
        { status: failure.status, message: failure.message },
        failure.status,
      )
    }
  }

  return { handle }
}
